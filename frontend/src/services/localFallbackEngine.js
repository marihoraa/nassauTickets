import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  TICKET_STATES,
  TICKET_TYPES,
  buildTicketCode,
  getDateKey,
  getExpectedNextCycleSlot,
  pickNextTicketByRule,
} from '../utils/ticketRules';
import { isSameDay, isSameMonth } from '../utils/formatters';

const CACHE_KEY = 'nassautickets_rn_contingency_v3';

const DEFAULT_USERS = [
  {
    id: 'usr-gestor-1',
    name: 'Mariana Costa',
    email: 'gestor@nassautickets.com',
    password: 'gestor123',
    role: 'GESTOR',
    active: true,
  },
  {
    id: 'usr-aa-1',
    name: 'Ana Paula Silva',
    email: 'ana.silva@nassautickets.com',
    password: 'atendente123',
    role: 'ATENDENTE',
    active: true,
  },
  {
    id: 'usr-aa-2',
    name: 'Carlos Eduardo Lima',
    email: 'carlos.lima@nassautickets.com',
    password: 'atendente123',
    role: 'ATENDENTE',
    active: true,
  },
];

const DEFAULT_DESKS = [
  { number: 1, label: 'Guichê 01', active: true },
  { number: 2, label: 'Guichê 02', active: true },
  { number: 3, label: 'Guichê 03', active: true },
  { number: 4, label: 'Guichê 04', active: true },
];

export function emptyOutageJournal() {
  return {
    batchId: null,
    outageStartedAt: null,
    emittedIds: [],
    calledIds: [],
  };
}

export function createSeedLocalState() {
  const now = new Date();
  const todayKey = getDateKey(now);
  const tickets = [];
  const seqMap = { SP: 0, SE: 0, SG: 0 };
  const nextSeq = (type) => {
    seqMap[type] = (seqMap[type] || 0) + 1;
    return seqMap[type];
  };

  const attendants = [
    { id: 'usr-aa-1', name: 'Ana Paula Silva' },
    { id: 'usr-aa-2', name: 'Carlos Eduardo Lima' },
    { id: 'usr-gestor-1', name: 'Mariana Costa' },
  ];

  const todaySeed = [
    { minsAgo: 85, type: 'SP', dur: 890, desk: 1, attended: true, recall: false },
    { minsAgo: 68, type: 'SE', dur: 64, desk: 2, attended: true, recall: false },
    { minsAgo: 52, type: 'SG', dur: 305, desk: 3, attended: true, recall: true },
    { minsAgo: 35, type: 'SP', dur: 940, desk: 4, attended: false, recall: true },
    { minsAgo: 18, type: 'SE', dur: 68, desk: 2, attended: true, recall: false },
  ];

  const recentCalls = [];
  todaySeed.forEach((item, idx) => {
    const issued = new Date(now.getTime() - item.minsAgo * 60000);
    const seq = nextSeq(item.type);
    const code = buildTicketCode(item.type, seq, issued);
    const aa = attendants[idx % attendants.length];
    const firstCall = new Date(issued.getTime() + 120000);
    const secondCall = item.recall ? new Date(firstCall.getTime() + 70000) : null;
    const refCall = secondCall || firstCall;
    const started = item.attended ? new Date(refCall.getTime() + 20000) : null;
    const finished = item.attended ? new Date(started.getTime() + item.dur * 1000) : null;

    const tkt = {
      id: `loc-d-${idx}`,
      code,
      type: item.type,
      sequence: seq,
      dateKey: todayKey,
      status: item.attended ? TICKET_STATES.ATENDIDA : TICKET_STATES.NAO_COMPARECEU,
      issuedAt: issued.toISOString(),
      firstCalledAt: firstCall.toISOString(),
      secondCalledAt: secondCall ? secondCall.toISOString() : null,
      startedAt: started ? started.toISOString() : null,
      finishedAt: finished ? finished.toISOString() : null,
      durationSeconds: item.attended ? item.dur : null,
      deskNumber: item.desk,
      attendantId: aa.id,
      attendantName: aa.name,
      discarded: false,
      reconciledFromOutage: false,
      stateHistory: item.attended
        ? ['EMITIDA', 'AGUARDANDO', 'CHAMADA', 'EM_ATENDIMENTO', 'ATENDIDA']
        : ['EMITIDA', 'AGUARDANDO', 'CHAMADA', 'CHAMADA_NOVAMENTE', 'NÃO_COMPARECEU'],
    };
    tickets.push(tkt);
    recentCalls.unshift({
      eventId: `loc-evt-${idx}`,
      ticketId: tkt.id,
      code: tkt.code,
      type: tkt.type,
      sequence: tkt.sequence,
      deskNumber: tkt.deskNumber,
      attendantName: tkt.attendantName,
      calledAt: refCall.toISOString(),
      isLastCall: Boolean(secondCall && !item.attended),
    });
  });

  ['SP', 'SE', 'SG', 'SP', 'SG'].forEach((type, idx) => {
    const issued = new Date(now.getTime() - (10 - idx * 2) * 60000);
    const seq = nextSeq(type);
    tickets.push({
      id: `loc-w-${idx}`,
      code: buildTicketCode(type, seq, issued),
      type,
      sequence: seq,
      dateKey: todayKey,
      status: TICKET_STATES.AGUARDANDO,
      issuedAt: issued.toISOString(),
      firstCalledAt: null,
      secondCalledAt: null,
      startedAt: null,
      finishedAt: null,
      durationSeconds: null,
      deskNumber: null,
      attendantId: null,
      attendantName: null,
      discarded: false,
      reconciledFromOutage: false,
      stateHistory: ['EMITIDA', 'AGUARDANDO'],
    });
  });

  return {
    users: DEFAULT_USERS,
    desks: DEFAULT_DESKS,
    tickets,
    recentCalls: recentCalls.slice(0, 5),
    lastCalledPriority: 'SE',
    shiftMode: 'simulated_open',
    dailySequences: { dateKey: todayKey, ...seqMap },
    outageJournal: emptyOutageJournal(),
  };
}

function normalizeLocalState(raw) {
  const base = raw || createSeedLocalState();
  return {
    ...base,
    users: base.users || DEFAULT_USERS,
    desks: base.desks || DEFAULT_DESKS,
    tickets: Array.isArray(base.tickets) ? base.tickets : [],
    recentCalls: Array.isArray(base.recentCalls) ? base.recentCalls : [],
    dailySequences: base.dailySequences || { dateKey: getDateKey(), SP: 0, SE: 0, SG: 0 },
    outageJournal: {
      ...emptyOutageJournal(),
      ...(base.outageJournal || {}),
    },
  };
}

export async function loadLocalState() {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) {
      const seed = createSeedLocalState();
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(seed));
      return seed;
    }
    return normalizeLocalState(JSON.parse(raw));
  } catch {
    return createSeedLocalState();
  }
}

export async function saveLocalState(nextState) {
  const normalized = normalizeLocalState(nextState);
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota issues
  }
  return normalized;
}

export function getOutagePendingStats(localState) {
  const j = localState?.outageJournal || emptyOutageJournal();
  const emittedCount = (j.emittedIds || []).length;
  const calledCount = (j.calledIds || []).length;
  const totalPending = emittedCount + calledCount;
  return {
    hasPending: totalPending > 0,
    emittedCount,
    calledCount,
    totalPending,
    batchId: j.batchId,
    outageStartedAt: j.outageStartedAt,
  };
}

export function ensureJournalStarted(localState) {
  const j = localState.outageJournal || emptyOutageJournal();
  if (j.batchId) return j;
  return {
    batchId: `outage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    outageStartedAt: new Date().toISOString(),
    emittedIds: [...(j.emittedIds || [])],
    calledIds: [...(j.calledIds || [])],
  };
}

/**
 * Espelha o estado real do banco de dados no cache local enquanto o sistema está online,
 * garantindo que em caso de queda do banco os guichês continuem operando sobre as senhas reais.
 */
export function mergeServerSnapshotToLocal(localState, { panelData, contingencyData }) {
  const normalized = normalizeLocalState(localState);
  const { hasPending } = getOutagePendingStats(normalized);
  if (hasPending) {
    // Nunca sobrescreve operações offline ainda não reconciliadas
    return normalized;
  }

  let nextTickets = normalized.tickets;
  if (contingencyData) {
    const liveIds = new Set();
    const freshLive = [
      ...(contingencyData.waitingTickets || []),
      ...(contingencyData.activeTickets || []),
    ];
    freshLive.forEach((t) => liveIds.add(t.id));

    // Preserva histórico concluído em cache e substitui integralmente fila aguardando + ativos pelos dados reais do banco
    const completedCache = normalized.tickets.filter(
      (t) =>
        !liveIds.has(t.id) &&
        (t.status === TICKET_STATES.ATENDIDA ||
          t.status === TICKET_STATES.NAO_COMPARECEU ||
          t.discarded)
    );
    nextTickets = [...completedCache, ...freshLive];
  }

  return {
    ...normalized,
    tickets: nextTickets,
    recentCalls: (contingencyData?.recentCalls || panelData?.recentCalls || normalized.recentCalls).slice(0, 5),
    desks: contingencyData?.desks || panelData?.desks || normalized.desks,
    lastCalledPriority:
      contingencyData?.lastCalledPriority ||
      panelData?.queue?.lastCalledPriority ||
      normalized.lastCalledPriority,
    shiftMode:
      contingencyData?.shift?.shiftMode ||
      panelData?.shift?.shiftMode ||
      normalized.shiftMode,
    dailySequences:
      contingencyData?.dailySequences ||
      panelData?.dailySequences ||
      normalized.dailySequences,
  };
}

export function buildLocalQueueSummary(localState) {
  const waiting = localState.tickets.filter(
    (t) => t.status === TICKET_STATES.AGUARDANDO && !t.discarded
  );
  const activeByDesk = {};
  localState.tickets
    .filter((t) =>
      [
        TICKET_STATES.CHAMADA,
        TICKET_STATES.CHAMADA_NOVAMENTE,
        TICKET_STATES.EM_ATENDIMENTO,
      ].includes(t.status)
    )
    .forEach((t) => {
      if (t.deskNumber) activeByDesk[String(t.deskNumber)] = t;
    });

  return {
    counts: {
      total: waiting.length,
      SP: waiting.filter((t) => t.type === 'SP').length,
      SE: waiting.filter((t) => t.type === 'SE').length,
      SG: waiting.filter((t) => t.type === 'SG').length,
    },
    activeByDesk,
    lastCalledPriority: localState.lastCalledPriority,
    expectedNextSlot: getExpectedNextCycleSlot(localState.lastCalledPriority),
  };
}

export function localEmitTicket(localState, type) {
  const normalized = normalizeLocalState(localState);
  const dt = new Date();
  const todayKey = getDateKey(dt);

  const cachedSeq =
    normalized.dailySequences?.dateKey === todayKey
      ? Number(normalized.dailySequences[type] || 0)
      : 0;
  const maxInTickets = normalized.tickets
    .filter((t) => t.dateKey === todayKey && t.type === type)
    .reduce((m, t) => Math.max(m, t.sequence || 0), 0);
  const seq = Math.max(cachedSeq, maxInTickets) + 1;

  const ticket = {
    id: `tkt-off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: buildTicketCode(type, seq, dt),
    type,
    sequence: seq,
    dateKey: todayKey,
    status: TICKET_STATES.AGUARDANDO,
    issuedAt: dt.toISOString(),
    firstCalledAt: null,
    secondCalledAt: null,
    startedAt: null,
    finishedAt: null,
    durationSeconds: null,
    deskNumber: null,
    attendantId: null,
    attendantName: null,
    discarded: false,
    reconciledFromOutage: true,
    stateHistory: [TICKET_STATES.EMITIDA, TICKET_STATES.AGUARDANDO],
  };

  const journal = ensureJournalStarted(normalized);
  const nextJournal = {
    ...journal,
    emittedIds: [...journal.emittedIds, ticket.id],
  };

  const nextState = {
    ...normalized,
    tickets: [...normalized.tickets, ticket],
    dailySequences: {
      ...(normalized.dailySequences?.dateKey === todayKey
        ? normalized.dailySequences
        : { dateKey: todayKey, SP: 0, SE: 0, SG: 0 }),
      dateKey: todayKey,
      [type]: seq,
    },
    outageJournal: nextJournal,
  };

  return { nextState, ticket };
}

export function localCallNext(localState, attendant, deskNumber) {
  const normalized = normalizeLocalState(localState);
  const busy = normalized.tickets.find(
    (t) =>
      t.deskNumber === Number(deskNumber) &&
      [
        TICKET_STATES.CHAMADA,
        TICKET_STATES.CHAMADA_NOVAMENTE,
        TICKET_STATES.EM_ATENDIMENTO,
      ].includes(t.status)
  );
  if (busy) {
    throw new Error(`Guichê ${String(deskNumber).padStart(2, '0')} já está atendendo ${busy.code}.`);
  }

  const candidate = pickNextTicketByRule(normalized.tickets, normalized.lastCalledPriority);
  if (!candidate) return { nextState: normalized, ticket: null };

  const nowIso = new Date().toISOString();
  const updated = {
    ...candidate,
    status: TICKET_STATES.CHAMADA,
    firstCalledAt: nowIso,
    deskNumber: Number(deskNumber),
    attendantId: attendant.id,
    attendantName: attendant.name,
    reconciledFromOutage: true,
    stateHistory: [...(candidate.stateHistory || ['EMITIDA', 'AGUARDANDO']), TICKET_STATES.CHAMADA],
  };

  const callEvent = {
    eventId: `loc-evt-${Date.now()}`,
    ticketId: updated.id,
    code: updated.code,
    type: updated.type,
    sequence: updated.sequence,
    deskNumber: updated.deskNumber,
    attendantName: updated.attendantName,
    calledAt: nowIso,
    isLastCall: false,
  };

  const journal = ensureJournalStarted(normalized);
  const nextCalledIds = journal.calledIds.includes(updated.id)
    ? journal.calledIds
    : [...journal.calledIds, updated.id];

  const nextState = {
    ...normalized,
    tickets: normalized.tickets.map((t) => (t.id === updated.id ? updated : t)),
    recentCalls: [
      callEvent,
      ...normalized.recentCalls.filter((c) => c.ticketId !== updated.id),
    ].slice(0, 5),
    lastCalledPriority: updated.type,
    outageJournal: {
      ...journal,
      calledIds: nextCalledIds,
    },
  };

  return { nextState, ticket: updated };
}

export function localRecordCalledTransition(localState, ticketId, updatedTicket, extraCallEvent = null) {
  const normalized = normalizeLocalState(localState);
  const journal = ensureJournalStarted(normalized);
  const nextCalledIds = journal.calledIds.includes(ticketId)
    ? journal.calledIds
    : [...journal.calledIds, ticketId];

  const nextRecent = extraCallEvent
    ? [extraCallEvent, ...normalized.recentCalls.filter((c) => c.ticketId !== ticketId)].slice(0, 5)
    : normalized.recentCalls;

  return {
    ...normalized,
    tickets: normalized.tickets.map((t) =>
      t.id === ticketId ? { ...updatedTicket, reconciledFromOutage: true } : t
    ),
    recentCalls: nextRecent,
    outageJournal: {
      ...journal,
      calledIds: nextCalledIds,
    },
  };
}

export function buildOutageReconciliationPayload(localState, actorName) {
  const normalized = normalizeLocalState(localState);
  const j = normalized.outageJournal || emptyOutageJournal();
  const byId = new Map(normalized.tickets.map((t) => [t.id, t]));

  const emittedTickets = (j.emittedIds || []).map((id) => byId.get(id)).filter(Boolean);
  const calledTickets = (j.calledIds || []).map((id) => byId.get(id)).filter(Boolean);

  return {
    batchId: j.batchId || `outage-${Date.now()}`,
    outageStartedAt: j.outageStartedAt,
    emittedTickets,
    calledTickets,
    lastCalledPriority: normalized.lastCalledPriority,
    actorName: actorName || 'Reconciliação Automática',
  };
}

export function clearOutageJournal(localState) {
  return {
    ...normalizeLocalState(localState),
    outageJournal: emptyOutageJournal(),
  };
}

export function buildLocalSummaryReport(localState, period = 'daily') {
  const ref = new Date();
  const scoped = localState.tickets.filter((t) =>
    period === 'daily' ? isSameDay(t.issuedAt, ref) : isSameMonth(t.issuedAt, ref)
  );
  const attended = scoped.filter((t) => t.status === TICKET_STATES.ATENDIDA);
  const noShow = scoped.filter((t) => t.status === TICKET_STATES.NAO_COMPARECEU);
  const totalIssued = scoped.length;
  const totalAttended = attended.length;
  const avgAllSeconds =
    totalAttended > 0
      ? attended.reduce((acc, t) => acc + (t.durationSeconds || 0), 0) / totalAttended
      : 0;

  const byType = ['SP', 'SE', 'SG'].map((code) => {
    const meta = TICKET_TYPES[code];
    const issuedList = scoped.filter((t) => t.type === code);
    const attList = issuedList.filter((t) => t.status === TICKET_STATES.ATENDIDA);
    const avgSec =
      attList.length > 0
        ? attList.reduce((acc, t) => acc + (t.durationSeconds || 0), 0) / attList.length
        : 0;
    return {
      type: code,
      label: meta.label,
      varianceLabel: meta.varianceLabel,
      issued: issuedList.length,
      attended: attList.length,
      avgSeconds: avgSec,
      withinSla: avgSec === 0 ? true : avgSec <= meta.targetMinutes * 60 * 1.35,
    };
  });

  const aaMap = {};
  attended.forEach((t) => {
    const name = t.attendantName || 'Não identificado';
    if (!aaMap[name]) aaMap[name] = { name, count: 0, totalSec: 0 };
    aaMap[name].count += 1;
    aaMap[name].totalSec += t.durationSeconds || 0;
  });

  return {
    period,
    totalIssued,
    totalAttended,
    noShowCount: noShow.length,
    attendanceRate: totalIssued > 0 ? Number(((totalAttended / totalIssued) * 100).toFixed(1)) : 0,
    abandonmentRate: totalIssued > 0 ? Number(((noShow.length / totalIssued) * 100).toFixed(1)) : 0,
    avgAllSeconds,
    byType,
    attendantPerformance: Object.values(aaMap)
      .map((a) => ({ ...a, avgSec: a.count ? a.totalSec / a.count : 0 }))
      .sort((a, b) => b.count - a.count),
  };
}
