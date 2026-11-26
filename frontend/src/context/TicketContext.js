import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest, checkPythonHealth, isOutageError } from '../services/api';
import {
  buildLocalQueueSummary,
  buildLocalSummaryReport,
  buildOutageReconciliationPayload,
  clearOutageJournal,
  createSeedLocalState,
  getOutagePendingStats,
  loadLocalState,
  localCallNext,
  localEmitTicket,
  localRecordCalledTransition,
  mergeServerSnapshotToLocal,
  saveLocalState,
} from '../services/localFallbackEngine';
import { TICKET_STATES, isWithinBusinessHours } from '../utils/ticketRules';
import { getTheme } from '../theme/tokens';
import { isSameDay, isSameMonth } from '../utils/formatters';

const TicketContext = createContext(null);

const AUTH_KEY = 'nassautickets_rn_auth_v2';
const A11Y_KEY = 'nassautickets_rn_a11y_v2';

export function TicketProvider({ children }) {
  const [recentCalls, setRecentCalls] = useState([]);
  const [queueSummary, setQueueSummary] = useState({
    counts: { total: 0, SP: 0, SE: 0, SG: 0 },
    activeByDesk: {},
    lastCalledPriority: 'SE',
    expectedNextSlot: 'Próxima prioridade do ciclo: Prioritária (SP)',
  });
  const [desks, setDesks] = useState([
    { number: 1, label: 'Guichê 01', active: true },
    { number: 2, label: 'Guichê 02', active: true },
    { number: 3, label: 'Guichê 03', active: true },
    { number: 4, label: 'Guichê 04', active: true },
  ]);
  const [shiftMode, setShiftModeState] = useState('simulated_open');
  const [simulateOutage, setSimulateOutage] = useState(false);
  const [pendingStats, setPendingStats] = useState({
    hasPending: false,
    emittedCount: 0,
    calledCount: 0,
    totalPending: 0,
  });
  const [lastReconciliation, setLastReconciliation] = useState(null);

  const [auth, setAuth] = useState({ user: null, token: null });
  const [selectedDesk, setSelectedDesk] = useState(1);
  const [now, setNow] = useState(() => new Date());
  const [toasts, setToasts] = useState([]);
  const [health, setHealth] = useState({
    healthy: true,
    latencyMs: null,
    database: 'connecting',
    mode: 'PYTHON_API',
  });
  const [a11y, setA11y] = useState({ highContrast: false, fontScale: 1 });

  const localStateRef = useRef(null);
  const reconcilingRef = useRef(false);
  const authRef = useRef(auth);
  authRef.current = auth;
  const simulateOutageRef = useRef(simulateOutage);
  simulateOutageRef.current = simulateOutage;
  const healthyRef = useRef(health.healthy);
  healthyRef.current = health.healthy;

  const addToast = useCallback((title, message, variant = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const applyLocalSnapshot = useCallback((loc) => {
    if (!loc) return;
    localStateRef.current = loc;
    setRecentCalls((loc.recentCalls || []).slice(0, 5));
    setQueueSummary(buildLocalQueueSummary(loc));
    setDesks(loc.desks || []);
    setShiftModeState(loc.shiftMode || 'simulated_open');
    setPendingStats(getOutagePendingStats(loc));
  }, []);

  const markOfflineNow = useCallback((mode = 'OFFLINE_CONTINGENCY') => {
    healthyRef.current = false;
    setHealth({
      healthy: false,
      latencyMs: null,
      database: 'offline-cache',
      mode,
    });
  }, []);

  // Carrega sessão, acessibilidade e cache local inicial
  useEffect(() => {
    (async () => {
      try {
        const [savedAuth, savedA11y, loc] = await Promise.all([
          AsyncStorage.getItem(AUTH_KEY),
          AsyncStorage.getItem(A11Y_KEY),
          loadLocalState(),
        ]);
        if (savedAuth) {
          const parsedAuth = JSON.parse(savedAuth);
          setAuth(parsedAuth);
          authRef.current = parsedAuth;
        }
        if (savedA11y) setA11y(JSON.parse(savedA11y));
        applyLocalSnapshot(loc);
      } catch {
        const seed = createSeedLocalState();
        applyLocalSnapshot(seed);
      }
    })();
  }, [applyLocalSnapshot]);

  // Relógio em tempo real (1s)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  /**
   * Reconcilia no banco de dados tudo o que ocorreu durante o período de queda:
   * - Insere novas senhas emitidas no Totem offline.
   * - Atualiza e RETIRA da fila (AGUARDANDO) todas as senhas chamadas na inatividade.
   */
  const reconcilePendingOutage = useCallback(async () => {
    const loc = localStateRef.current || (await loadLocalState());
    const stats = getOutagePendingStats(loc);
    if (!stats.hasPending || reconcilingRef.current) {
      return null;
    }

    reconcilingRef.current = true;
    try {
      const currentAuth = authRef.current;
      const payload = buildOutageReconciliationPayload(loc, currentAuth.user?.name);
      const tokenToSend =
        currentAuth.token && currentAuth.token !== 'offline-token'
          ? currentAuth.token
          : undefined;

      const res = await apiRequest('/tickets/reconcile-outage', {
        method: 'POST',
        token: tokenToSend,
        idempotencyKey: payload.batchId,
        body: payload,
      });

      const cleared = await saveLocalState(clearOutageJournal(loc));
      localStateRef.current = cleared;
      setPendingStats(getOutagePendingStats(cleared));

      const rec = res?.reconciliation || null;
      if (rec) {
        setLastReconciliation(rec);
        const removedCount = rec.removedFromQueueCount || 0;
        const emittedCount = rec.emittedSyncedCount || 0;
        const parts = [];
        if (removedCount > 0) {
          parts.push(
            `${removedCount} senha(s) chamada(s) na inatividade retirada(s) da fila`
          );
        }
        if (emittedCount > 0) {
          parts.push(`${emittedCount} emissão(ões) offline gravada(s) no banco`);
        }
        addToast(
          'Banco atualizado pós-queda',
          parts.join(' · ') || 'Sincronização concluída sem pendências.',
          'success'
        );
      }
      return rec;
    } finally {
      reconcilingRef.current = false;
    }
  }, [addToast]);

  // Sincronização contínua com Backend Python (polling leve a cada 3s)
  const syncFromPython = useCallback(
    async (forceOnline = false) => {
      if (simulateOutageRef.current && !forceOnline) {
        markOfflineNow('SIMULATED_OUTAGE');
        return false;
      }

      try {
        const started = Date.now();

        // 1) Se há registros de contingência acumulados durante a queda, reconcilia NO BANCO primeiro!
        const currentLoc = localStateRef.current || (await loadLocalState());
        if (getOutagePendingStats(currentLoc).hasPending) {
          await reconcilePendingOutage();
        }

        // 2) Busca o estado oficial atualizado do banco
        const data = await apiRequest('/tickets/panel');
        setRecentCalls((data.recentCalls || []).slice(0, 5));
        if (data.queue) setQueueSummary(data.queue);
        if (data.desks) setDesks(data.desks);
        if (data.shift) {
          setShiftModeState(data.shift.shiftMode);
          if (!forceOnline) {
            const flag = Boolean(data.shift.simulateOutage);
            setSimulateOutage(flag);
            simulateOutageRef.current = flag;
          }
        }

        // 3) Se operador estiver autenticado com token real, espelha a fila real no cache local
        let contingencyData = null;
        const currentAuth = authRef.current;
        if (currentAuth.token && currentAuth.token !== 'offline-token') {
          try {
            contingencyData = await apiRequest('/tickets/contingency-snapshot', {
              token: currentAuth.token,
            });
          } catch {
            contingencyData = null;
          }
        }

        const latestLoc = localStateRef.current || (await loadLocalState());
        const mirrored = await saveLocalState(
          mergeServerSnapshotToLocal(latestLoc, {
            panelData: data,
            contingencyData,
          })
        );
        localStateRef.current = mirrored;
        setPendingStats(getOutagePendingStats(mirrored));

        healthyRef.current = true;
        setHealth({
          healthy: true,
          latencyMs: Date.now() - started,
          database: 'python-api',
          mode: 'PYTHON_API',
        });
        return true;
      } catch {
        markOfflineNow(simulateOutageRef.current ? 'SIMULATED_OUTAGE' : 'OFFLINE_CONTINGENCY');
        const loc = localStateRef.current || (await loadLocalState());
        applyLocalSnapshot(loc);
        return false;
      }
    },
    [reconcilePendingOutage, applyLocalSnapshot, markOfflineNow]
  );

  useEffect(() => {
    syncFromPython(false);
    const interval = setInterval(() => syncFromPython(false), 3000);
    return () => clearInterval(interval);
  }, [syncFromPython]);

  const runHealthCheck = useCallback(async () => {
    if (simulateOutageRef.current) {
      markOfflineNow('SIMULATED_OUTAGE');
      return false;
    }
    const res = await checkPythonHealth();
    setHealth(res);
    if (res.healthy) {
      await syncFromPython(true);
    }
    return res.healthy;
  }, [syncFromPython, markOfflineNow]);

  const isOpen = isWithinBusinessHours(shiftMode, now);
  const currentUser = auth.user;
  const theme = getTheme(a11y.highContrast);

  // Autenticação AA / Gestor
  const login = useCallback(
    async (email, password) => {
      const normalized = email.trim().toLowerCase();

      const performOfflineLogin = async () => {
        const loc = localStateRef.current || (await loadLocalState());
        const found = loc.users.find(
          (u) => u.email.toLowerCase() === normalized && u.password === password && u.active
        );
        if (!found) {
          return { ok: false, error: 'E-mail ou senha inválidos (modo contingência).' };
        }
        const safeUser = {
          id: found.id,
          name: found.name,
          email: found.email,
          role: found.role,
        };
        const nextAuth = { user: safeUser, token: 'offline-token' };
        setAuth(nextAuth);
        authRef.current = nextAuth;
        await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(nextAuth));
        applyLocalSnapshot(loc);
        addToast(
          'Acesso em contingência',
          `Operando como ${safeUser.name} (offline).`,
          'warning'
        );
        return { ok: true, user: safeUser };
      };

      if (simulateOutageRef.current || !healthyRef.current) {
        return performOfflineLogin();
      }

      try {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          body: { email: normalized, password },
        });
        const nextAuth = { user: res.user, token: res.token };
        setAuth(nextAuth);
        authRef.current = nextAuth;
        await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(nextAuth));
        addToast('Acesso autorizado', `Bem-vindo(a), ${res.user.name}.`, 'success');
        await syncFromPython(false);
        return { ok: true, user: res.user };
      } catch (err) {
        if (isOutageError(err)) {
          markOfflineNow('OFFLINE_CONTINGENCY');
          return performOfflineLogin();
        }
        return { ok: false, error: err.message };
      }
    },
    [addToast, syncFromPython, applyLocalSnapshot, markOfflineNow]
  );

  const logout = useCallback(async () => {
    setAuth({ user: null, token: null });
    authRef.current = { user: null, token: null };
    await AsyncStorage.removeItem(AUTH_KEY);
    addToast('Sessão encerrada', 'Você saiu do posto de atendimento.', 'info');
  }, [addToast]);

  // Ações de Senha (Python API + Contingency Fallback instantâneo)
  const emitTicket = useCallback(
    async (type) => {
      if (!isOpen) {
        addToast('Expediente encerrado', 'Emissão ativa das 07:00 às 17:00.', 'warning');
        return null;
      }

      const emitLocally = async () => {
        const loc = localStateRef.current || (await loadLocalState());
        const { nextState, ticket } = localEmitTicket(loc, type);
        const saved = await saveLocalState(nextState);
        applyLocalSnapshot(saved);
        addToast(
          'Senha emitida (Contingência)',
          `Senha ${ticket.code} salva localmente para sincronização.`,
          'warning'
        );
        return ticket;
      };

      if (simulateOutageRef.current || !healthyRef.current) {
        return emitLocally();
      }

      try {
        const res = await apiRequest('/tickets', { method: 'POST', body: { type } });
        await syncFromPython(false);
        addToast('Senha emitida', `Senha ${res.ticket.code} adicionada à fila.`, 'success');
        return res.ticket;
      } catch (err) {
        if (!isOutageError(err)) {
          addToast('Erro ao emitir senha', err.message, 'error');
          return null;
        }
        markOfflineNow('OFFLINE_CONTINGENCY');
        return emitLocally();
      }
    },
    [isOpen, addToast, syncFromPython, applyLocalSnapshot, markOfflineNow]
  );

  const callNextTicket = useCallback(
    async (deskOverride) => {
      const currentAuth = authRef.current;
      if (!currentAuth.user) {
        addToast('Identificação necessária', 'Selecione ou autentique um colaborador.', 'warning');
        return null;
      }
      if (!isOpen) {
        addToast('Expediente encerrado', 'Novas chamadas bloqueadas após as 17:00.', 'warning');
        return null;
      }
      const deskNum = Number(deskOverride || selectedDesk);

      const callLocally = async () => {
        try {
          const loc = localStateRef.current || (await loadLocalState());
          const { nextState, ticket } = localCallNext(loc, currentAuth.user, deskNum);
          const saved = await saveLocalState(nextState);
          applyLocalSnapshot(saved);
          if (!ticket) {
            addToast('Fila vazia', 'Não há senhas aguardando no momento.', 'info');
            return null;
          }
          addToast(
            `Senha ${ticket.code} chamada (Contingência)`,
            `Guichê ${String(deskNum).padStart(2, '0')} · Será retirada da fila do banco ao reconectar.`,
            'warning'
          );
          return ticket;
        } catch (locErr) {
          addToast('Atenção na chamada', locErr.message, 'warning');
          return null;
        }
      };

      if (simulateOutageRef.current || !healthyRef.current) {
        return callLocally();
      }

      try {
        const res = await apiRequest('/tickets/call-next', {
          method: 'POST',
          token: currentAuth.token,
          idempotencyKey: `${currentAuth.user.id}-${deskNum}-${Date.now()}`,
          body: { deskNumber: deskNum },
        });
        await syncFromPython(false);
        if (!res.ticket) {
          addToast('Fila vazia', 'Não há senhas aguardando no momento.', 'info');
          return null;
        }
        addToast(
          `Senha ${res.ticket.code} chamada`,
          `Direcionada ao Guichê ${String(deskNum).padStart(2, '0')}.`,
          'success'
        );
        return res.ticket;
      } catch (err) {
        if (!isOutageError(err)) {
          addToast('Atenção na chamada', err.message, 'warning');
          return null;
        }
        markOfflineNow('OFFLINE_CONTINGENCY');
        return callLocally();
      }
    },
    [isOpen, selectedDesk, addToast, syncFromPython, applyLocalSnapshot, markOfflineNow]
  );

  const runTicketTransition = useCallback(
    async (ticketId, actionPath, localMutator, successTitle, successMsg, variant = 'success') => {
      const currentAuth = authRef.current;
      if (!currentAuth.user) return null;

      const transitionLocally = async () => {
        try {
          const loc = localStateRef.current || (await loadLocalState());
          const { nextState, ticket } = localMutator(loc, ticketId);
          const saved = await saveLocalState(nextState);
          applyLocalSnapshot(saved);
          addToast(successTitle, `${successMsg(ticket)} (contingência)`, 'warning');
          return ticket;
        } catch (locErr) {
          addToast('Operação não permitida', locErr.message, 'error');
          return null;
        }
      };

      if (simulateOutageRef.current || !healthyRef.current) {
        return transitionLocally();
      }

      try {
        const res = await apiRequest(`/tickets/${ticketId}/${actionPath}`, {
          method: 'POST',
          token: currentAuth.token,
        });
        await syncFromPython(false);
        addToast(successTitle, successMsg(res.ticket), variant);
        return res.ticket;
      } catch (err) {
        if (!isOutageError(err)) {
          addToast('Operação não permitida', err.message, 'error');
          return null;
        }
        markOfflineNow('OFFLINE_CONTINGENCY');
        return transitionLocally();
      }
    },
    [addToast, syncFromPython, applyLocalSnapshot, markOfflineNow]
  );

  const recallTicket = useCallback(
    (ticketId) =>
      runTicketTransition(
        ticketId,
        'recall',
        (loc, id) => {
          const target = loc.tickets.find((t) => t.id === id);
          if (!target || target.status !== TICKET_STATES.CHAMADA) {
            throw new Error('A segunda chamada só pode ser feita após a primeira.');
          }
          const nowIso = new Date().toISOString();
          const updated = {
            ...target,
            status: TICKET_STATES.CHAMADA_NOVAMENTE,
            secondCalledAt: nowIso,
            stateHistory: [...(target.stateHistory || []), TICKET_STATES.CHAMADA_NOVAMENTE],
          };
          const evt = {
            eventId: `loc-evt-${Date.now()}-recall`,
            ticketId: updated.id,
            code: updated.code,
            type: updated.type,
            sequence: updated.sequence,
            deskNumber: updated.deskNumber,
            attendantName: updated.attendantName,
            calledAt: nowIso,
            isLastCall: true,
          };
          return {
            ticket: updated,
            nextState: localRecordCalledTransition(loc, id, updated, evt),
          };
        },
        'Última chamada enviada',
        (t) => `Anunciando novamente a senha ${t.code}.`,
        'warning'
      ),
    [runTicketTransition]
  );

  const startService = useCallback(
    (ticketId) =>
      runTicketTransition(
        ticketId,
        'start',
        (loc, id) => {
          const target = loc.tickets.find((t) => t.id === id);
          if (!target) throw new Error('Senha não encontrada.');
          const nowIso = new Date().toISOString();
          const updated = {
            ...target,
            status: TICKET_STATES.EM_ATENDIMENTO,
            startedAt: nowIso,
            stateHistory: [...(target.stateHistory || []), TICKET_STATES.EM_ATENDIMENTO],
          };
          return {
            ticket: updated,
            nextState: localRecordCalledTransition(loc, id, updated),
          };
        },
        'Atendimento iniciado',
        (t) => `Cronômetro ativo para ${t.code}.`,
        'success'
      ),
    [runTicketTransition]
  );

  const finishService = useCallback(
    (ticketId) =>
      runTicketTransition(
        ticketId,
        'finish',
        (loc, id) => {
          const target = loc.tickets.find((t) => t.id === id);
          if (!target) throw new Error('Senha não encontrada.');
          const nowDt = new Date();
          const startedMs = target.startedAt ? new Date(target.startedAt).getTime() : nowDt.getTime();
          const updated = {
            ...target,
            status: TICKET_STATES.ATENDIDA,
            finishedAt: nowDt.toISOString(),
            durationSeconds: Math.max(1, Math.round((nowDt.getTime() - startedMs) / 1000)),
            stateHistory: [...(target.stateHistory || []), TICKET_STATES.ATENDIDA],
          };
          return {
            ticket: updated,
            nextState: localRecordCalledTransition(loc, id, updated),
          };
        },
        'Atendimento finalizado',
        (t) => `Senha ${t.code} concluída e auditada.`,
        'success'
      ),
    [runTicketTransition]
  );

  const markNoShow = useCallback(
    (ticketId) =>
      runTicketTransition(
        ticketId,
        'no-show',
        (loc, id) => {
          const target = loc.tickets.find((t) => t.id === id);
          if (!target || target.status !== TICKET_STATES.CHAMADA_NOVAMENTE) {
            throw new Error('Ausência só pode ser registrada após duas chamadas.');
          }
          const updated = {
            ...target,
            status: TICKET_STATES.NAO_COMPARECEU,
            startedAt: null,
            finishedAt: null,
            durationSeconds: null,
            stateHistory: [...(target.stateHistory || []), TICKET_STATES.NAO_COMPARECEU],
          };
          return {
            ticket: updated,
            nextState: localRecordCalledTransition(loc, id, updated),
          };
        },
        'Ausência registrada',
        (t) => `Senha ${t.code} marcada como NÃO_COMPARECEU.`,
        'warning'
      ),
    [runTicketTransition]
  );

  // Relatórios & Gestão (exclusivo GESTOR)
  const fetchManagerSnapshot = useCallback(
    async ({ period = 'daily', type = 'ALL', query = '' } = {}) => {
      const token = authRef.current.token;
      try {
        if (simulateOutageRef.current || !healthyRef.current) {
          throw { isOutage: true, code: 'SERVER_UNAVAILABLE' };
        }
        const [summary, detailed, audit, usersRes, recRes] = await Promise.all([
          apiRequest(`/reports/summary?period=${period}`, { token }),
          apiRequest(
            `/reports/detailed?period=${period}&type=${type}&q=${encodeURIComponent(query)}`,
            { token }
          ),
          apiRequest(`/reports/audit?period=${period}`, { token }),
          apiRequest('/users', { token }),
          apiRequest('/reports/reconciliations', { token }).catch(() => ({ rows: [] })),
        ]);
        return {
          summary,
          detailed: detailed.rows || [],
          audit: audit.rows || [],
          users: usersRes.users || [],
          reconciliations: recRes.rows || [],
        };
      } catch {
        const loc = localStateRef.current || (await loadLocalState());
        const ref = new Date();
        const scoped = loc.tickets.filter((t) =>
          period === 'daily' ? isSameDay(t.issuedAt, ref) : isSameMonth(t.issuedAt, ref)
        );
        const qLower = query.trim().toLowerCase();
        const detailed = scoped
          .filter((t) => (type === 'ALL' ? true : t.type === type))
          .filter((t) =>
            qLower
              ? t.code.toLowerCase().includes(qLower) ||
                (t.attendantName || '').toLowerCase().includes(qLower)
              : true
          )
          .map((t) => ({
            ...t,
            reportAttendedAt: t.status === TICKET_STATES.ATENDIDA ? t.startedAt : null,
            reportDeskLabel:
              t.status === TICKET_STATES.ATENDIDA && t.deskNumber
                ? `Guichê ${String(t.deskNumber).padStart(2, '0')}`
                : '',
          }));
        const audit = scoped.filter((t) => t.firstCalledAt);
        return {
          summary: buildLocalSummaryReport(loc, period),
          detailed,
          audit,
          users: loc.users,
          reconciliations: lastReconciliation ? [lastReconciliation] : [],
        };
      }
    },
    [lastReconciliation]
  );

  const setShiftMode = useCallback(
    async (mode) => {
      try {
        if (simulateOutageRef.current) throw { isOutage: true };
        const res = await apiRequest('/settings/shift', {
          method: 'PATCH',
          token: authRef.current.token,
          body: { shiftMode: mode },
        });
        setShiftModeState(res.shiftMode);
        await syncFromPython(false);
        if (res.discardedCount > 0) {
          addToast(
            'Fim de expediente aplicado',
            `${res.discardedCount} senha(s) pendente(s) descartada(s).`,
            'warning'
          );
        }
      } catch {
        const loc = localStateRef.current || (await loadLocalState());
        let discarded = 0;
        const nextTickets =
          mode === 'simulated_closed'
            ? loc.tickets.map((t) => {
                if (t.status === TICKET_STATES.AGUARDANDO && !t.discarded) {
                  discarded += 1;
                  return { ...t, discarded: true };
                }
                return t;
              })
            : loc.tickets;
        const nextLoc = await saveLocalState({ ...loc, shiftMode: mode, tickets: nextTickets });
        applyLocalSnapshot(nextLoc);
        if (discarded > 0) {
          addToast('Fim de expediente', `${discarded} senha(s) descartada(s).`, 'warning');
        }
      }
    },
    [syncFromPython, addToast, applyLocalSnapshot]
  );

  const toggleSimulatedOutage = useCallback(
    async (forceVal) => {
      const nextVal = typeof forceVal === 'boolean' ? forceVal : !simulateOutageRef.current;

      if (nextVal) {
        // Antes de simular a queda, garante que o cache local tem o último snapshot real do banco!
        await syncFromPython(false);
      }

      setSimulateOutage(nextVal);
      simulateOutageRef.current = nextVal;

      try {
        await apiRequest('/settings/outage', {
          method: 'PATCH',
          token: authRef.current.token,
          body: { simulateOutage: nextVal },
        });
      } catch {
        // Permite alternar mesmo se a comunicação já estiver interrompida
      }

      if (nextVal) {
        markOfflineNow('SIMULATED_OUTAGE');
        const loc = localStateRef.current || (await loadLocalState());
        applyLocalSnapshot(loc);
        addToast(
          'Queda do banco simulada',
          'Contingência local ativa. Você pode continuar chamando senhas normalmente; elas serão retiradas da fila do banco ao restabelecer.',
          'error'
        );
      } else {
        await syncFromPython(true);
      }
    },
    [addToast, syncFromPython, markOfflineNow, applyLocalSnapshot]
  );

  const addAttendant = useCallback(
    async ({ name, email, password }) => {
      try {
        await apiRequest('/users', {
          method: 'POST',
          token: authRef.current.token,
          body: { name, email, password },
        });
        addToast('Colaborador cadastrado', `${name} adicionado com perfil Atendente.`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    },
    [addToast]
  );

  const toggleAttendantActive = useCallback(
    async (userId) => {
      try {
        await apiRequest(`/users/${userId}/toggle`, {
          method: 'PATCH',
          token: authRef.current.token,
        });
      } catch (err) {
        addToast('Erro', err.message, 'error');
      }
    },
    [addToast]
  );

  const addDesk = useCallback(async () => {
    try {
      const res = await apiRequest('/desks', { method: 'POST', token: authRef.current.token });
      await syncFromPython(false);
      addToast('Guichê cadastrado', `${res.desk.label} disponível.`, 'success');
    } catch (err) {
      addToast('Erro ao criar guichê', err.message, 'error');
    }
  }, [syncFromPython, addToast]);

  const toggleDeskActive = useCallback(
    async (deskNumber) => {
      try {
        await apiRequest(`/desks/${deskNumber}/toggle`, {
          method: 'PATCH',
          token: authRef.current.token,
        });
        await syncFromPython(false);
      } catch (err) {
        addToast('Erro ao alterar guichê', err.message, 'error');
      }
    },
    [syncFromPython, addToast]
  );

  const resetDemoData = useCallback(async () => {
    try {
      await apiRequest('/settings/reset-demo', { method: 'POST', token: authRef.current.token });
      const fresh = await saveLocalState(clearOutageJournal(createSeedLocalState()));
      localStateRef.current = fresh;
      setLastReconciliation(null);
      await syncFromPython(true);
      addToast('Base reinicializada', 'Dados de homologação restaurados no banco.', 'info');
    } catch {
      const fresh = await saveLocalState(createSeedLocalState());
      applyLocalSnapshot(fresh);
      setLastReconciliation(null);
      addToast('Base local restaurada', 'Cache de contingência reinicializado.', 'info');
    }
  }, [syncFromPython, addToast, applyLocalSnapshot]);

  // Acessibilidade
  const toggleHighContrast = useCallback(async () => {
    setA11y((prev) => {
      const next = { ...prev, highContrast: !prev.highContrast };
      AsyncStorage.setItem(A11Y_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const adjustFontScale = useCallback(async (delta) => {
    setA11y((prev) => {
      const next = {
        ...prev,
        fontScale: Math.min(1.25, Math.max(0.9, Number((prev.fontScale + delta).toFixed(2)))),
      };
      AsyncStorage.setItem(A11Y_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = {
    theme,
    a11y,
    now,
    isOpen,
    shiftMode,
    simulateOutage,
    pendingSyncCount: pendingStats.totalPending,
    pendingStats,
    lastReconciliation,
    health,
    recentCalls,
    queueSummary,
    desks,
    currentUser,
    selectedDesk,
    setSelectedDesk,
    toasts,
    addToast,
    dismissToast,
    login,
    logout,
    emitTicket,
    callNextTicket,
    recallTicket,
    startService,
    finishService,
    markNoShow,
    fetchManagerSnapshot,
    setShiftMode,
    toggleSimulatedOutage,
    runHealthCheck,
    addAttendant,
    toggleAttendantActive,
    addDesk,
    toggleDeskActive,
    resetDemoData,
    toggleHighContrast,
    adjustFontScale,
  };

  return <TicketContext.Provider value={value}>{children}</TicketContext.Provider>;
}

export function useTickets() {
  const ctx = useContext(TicketContext);
  if (!ctx) throw new Error('useTickets deve ser usado dentro de TicketProvider');
  return ctx;
}
