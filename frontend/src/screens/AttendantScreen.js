import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import {
  STATE_FLOW_ORDER,
  STATE_LABELS,
  TICKET_STATES,
  TICKET_TYPES,
} from '../utils/ticketRules';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { formatDuration, formatTime } from '../utils/formatters';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';

export function AttendantScreen({ onOpenManager }) {
  const {
    theme,
    a11y,
    now,
    isOpen,
    currentUser,
    desks,
    selectedDesk,
    setSelectedDesk,
    queueSummary,
    callNextTicket,
    recallTicket,
    startService,
    finishService,
    markNoShow,
  } = useTickets();

  const { width } = useWindowDimensions();
  const isWide = width >= 920;
  const [busy, setBusy] = useState(false);

  const activeDesks = desks.filter((d) => d.active);
  const currentTicket = queueSummary?.activeByDesk?.[String(selectedDesk)] || null;
  const counts = queueSummary?.counts || { total: 0, SP: 0, SE: 0, SG: 0 };

  const elapsedSeconds =
    currentTicket?.status === TICKET_STATES.EM_ATENDIMENTO && currentTicket.startedAt
      ? Math.max(0, Math.floor((now.getTime() - new Date(currentTicket.startedAt).getTime()) / 1000))
      : 0;

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const canCallNext = !currentTicket && isOpen && counts.total > 0;
  const canRecall = currentTicket?.status === TICKET_STATES.CHAMADA;
  const canStart =
    currentTicket?.status === TICKET_STATES.CHAMADA ||
    currentTicket?.status === TICKET_STATES.CHAMADA_NOVAMENTE;
  const canFinish = currentTicket?.status === TICKET_STATES.EM_ATENDIMENTO;
  const canNoShow = currentTicket?.status === TICKET_STATES.CHAMADA_NOVAMENTE;

  return (
    <View style={{ gap: 16 }}>
      {/* Barra superior da estação de recepção */}
      <View
        style={[
          styles.stationHeader,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={{ gap: 2 }}>
          <Text
            style={[
              styles.pageTitle,
              { color: theme.text, fontSize: scaleFont(19, a11y.fontScale) },
            ]}
          >
            Posto de Atendimento
          </Text>
          <Text style={{ fontSize: 12, color: theme.textSecondary }}>
            Colaborador: <Text style={{ fontWeight: '700', color: theme.text }}>{currentUser.name}</Text>
            {' · '}
            {currentUser.role === 'GESTOR' ? 'Coordenação' : 'Atendente'}
          </Text>
        </View>

        <View style={styles.stationControls}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {activeDesks.map((d) => {
              const active = Number(selectedDesk) === Number(d.number);
              return (
                <Pressable
                  key={d.number}
                  onPress={() => setSelectedDesk(d.number)}
                  style={[
                    styles.deskTab,
                    {
                      backgroundColor: active ? theme.navy : theme.surfaceSubtle,
                      borderColor: active ? theme.navy : theme.borderStrong,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      fontWeight: '700',
                      fontSize: 12,
                      color: active ? theme.onNavy : theme.text,
                    }}
                  >
                    {d.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {currentUser.role === 'GESTOR' && (
            <Pressable
              onPress={onOpenManager}
              style={[
                styles.outlineBtn,
                { borderColor: theme.borderStrong, backgroundColor: theme.surface },
              ]}
            >
              <Ionicons name="bar-chart-outline" size={15} color={theme.text} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>
                Relatórios
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={[styles.workspace, isWide && styles.workspaceWide]}>
        {/* Coluna Principal: Atendimento no Guichê */}
        <View
          style={[
            styles.panel,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              flex: isWide ? 1.55 : undefined,
            },
          ]}
        >
          <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[styles.panelTitle, { color: theme.text }]}>
                GUICHÊ {String(selectedDesk).padStart(2, '0')}
              </Text>
              {currentTicket ? (
                <StatusBadge status={currentTicket.status} />
              ) : (
                <View style={[styles.freeTag, { backgroundColor: theme.successBg, borderColor: theme.successBorder }]}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.success }}>LIVRE</Text>
                </View>
              )}
            </View>
            {currentTicket && <PriorityBadge type={currentTicket.type} showFull />}
          </View>

          <View style={styles.panelBody}>
            {currentTicket ? (
              <>
                {/* Display da senha + cronômetro */}
                <View
                  style={[
                    styles.ticketReadout,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                >
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[styles.microLabel, { color: theme.textMuted }]}>
                      SENHA EM ATENDIMENTO NO GUICHÊ
                    </Text>
                    <Text
                      style={[
                        styles.ticketCode,
                        {
                          color: theme.isHighContrast ? '#FFD60A' : theme.navy,
                          fontSize: scaleFont(36, a11y.fontScale),
                        },
                      ]}
                    >
                      {currentTicket.code}
                    </Text>
                  </View>

                  {currentTicket.status === TICKET_STATES.EM_ATENDIMENTO && (
                    <View
                      style={[
                        styles.chronoBox,
                        { backgroundColor: theme.primarySoft, borderColor: theme.primaryBorder },
                      ]}
                    >
                      <Ionicons name="time-outline" size={15} color={theme.primary} />
                      <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', fontSize: 14, color: theme.primary }}>
                        {formatDuration(elapsedSeconds)}
                      </Text>
                    </View>
                  )}

                  {/* Trilha linear limpa da máquina de estados */}
                  <View style={styles.stepperRow}>
                    {STATE_FLOW_ORDER.map((st, index) => {
                      const isCurr = currentTicket.status === st;
                      const isDone = !isCurr && (currentTicket.stateHistory || []).includes(st);
                      return (
                        <View key={st} style={styles.stepNode}>
                          <View
                            style={[
                              styles.stepDot,
                              {
                                backgroundColor: isCurr
                                  ? theme.primary
                                  : isDone
                                  ? theme.success
                                  : theme.borderStrong,
                              },
                            ]}
                          />
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: isCurr ? '800' : '600',
                              color: isCurr
                                ? theme.primary
                                : isDone
                                ? theme.text
                                : theme.textMuted,
                            }}
                          >
                            {STATE_LABELS[st]}
                          </Text>
                          {index < STATE_FLOW_ORDER.length - 1 && (
                            <Text style={{ color: theme.borderStrong, fontSize: 10 }}>›</Text>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>

                {/* Grade de registros de horário */}
                <View style={[styles.timeGrid, { borderColor: theme.border }]}>
                  <View style={styles.timeCell}>
                    <Text style={[styles.microLabel, { color: theme.textMuted }]}>EMISSÃO</Text>
                    <Text style={[styles.timeVal, { color: theme.text }]}>
                      {formatTime(currentTicket.issuedAt)}
                    </Text>
                  </View>
                  <View style={[styles.timeCell, { borderLeftWidth: 1, borderLeftColor: theme.border }]}>
                    <Text style={[styles.microLabel, { color: theme.textMuted }]}>1ª CHAMADA</Text>
                    <Text style={[styles.timeVal, { color: theme.text }]}>
                      {formatTime(currentTicket.firstCalledAt)}
                    </Text>
                  </View>
                  <View style={[styles.timeCell, { borderLeftWidth: 1, borderLeftColor: theme.border }]}>
                    <Text style={[styles.microLabel, { color: theme.textMuted }]}>2ª CHAMADA</Text>
                    <Text style={[styles.timeVal, { color: currentTicket.secondCalledAt ? theme.warning : theme.textMuted }]}>
                      {currentTicket.secondCalledAt ? formatTime(currentTicket.secondCalledAt) : '—'}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <View
                style={[
                  styles.idleBox,
                  { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                ]}
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>
                  Guichê disponível
                </Text>
                <Text style={{ fontSize: 13, color: theme.textSecondary, textAlign: 'center', maxWidth: 360 }}>
                  {!isOpen
                    ? 'Expediente encerrado (07h às 17h). Novas chamadas bloqueadas.'
                    : counts.total > 0
                    ? `${counts.total} paciente(s) aguardando na fila. Acione a chamada para iniciar.`
                    : 'Não há senhas aguardando na fila no momento.'}
                </Text>
              </View>
            )}

            {/* Barra de ações com hierarquia clínica clara */}
            <View style={{ gap: 10 }}>
              <Pressable
                disabled={!canCallNext || busy}
                onPress={() => run(() => callNextTicket(selectedDesk))}
                accessibilityRole="button"
                style={[
                  styles.primaryAction,
                  { backgroundColor: theme.primary, opacity: canCallNext && !busy ? 1 : 0.4 },
                ]}
              >
                <Ionicons name="megaphone-outline" size={18} color={theme.onPrimary} />
                <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 14 }}>
                  Chamar Próxima Senha
                </Text>
              </Pressable>

              <View style={styles.actionGrid}>
                <Pressable
                  disabled={!canStart || busy}
                  onPress={() => run(() => startService(currentTicket.id))}
                  style={[
                    styles.secondaryAction,
                    {
                      backgroundColor: canStart ? theme.navy : theme.surfaceSubtle,
                      borderColor: canStart ? theme.navy : theme.border,
                      opacity: canStart ? 1 : 0.45,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: '700',
                      fontSize: 13,
                      color: canStart ? theme.onNavy : theme.textMuted,
                    }}
                  >
                    Iniciar Atendimento
                  </Text>
                </Pressable>

                <Pressable
                  disabled={!canRecall || busy}
                  onPress={() => run(() => recallTicket(currentTicket.id))}
                  style={[
                    styles.secondaryAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: canRecall ? theme.warningStrong : theme.border,
                      opacity: canRecall ? 1 : 0.45,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: '700',
                      fontSize: 13,
                      color: canRecall ? theme.warning : theme.textMuted,
                    }}
                  >
                    Chamar Novamente
                  </Text>
                </Pressable>

                <Pressable
                  disabled={!canFinish || busy}
                  onPress={() => run(() => finishService(currentTicket.id))}
                  style={[
                    styles.secondaryAction,
                    {
                      backgroundColor: canFinish ? theme.success : theme.surfaceSubtle,
                      borderColor: canFinish ? theme.success : theme.border,
                      opacity: canFinish ? 1 : 0.45,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: '700',
                      fontSize: 13,
                      color: canFinish ? '#FFFFFF' : theme.textMuted,
                    }}
                  >
                    Finalizar Atendimento
                  </Text>
                </Pressable>

                <Pressable
                  disabled={!canNoShow || busy}
                  onPress={() => run(() => markNoShow(currentTicket.id))}
                  style={[
                    styles.secondaryAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: canNoShow ? theme.danger : theme.border,
                      opacity: canNoShow ? 1 : 0.45,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: '700',
                      fontSize: 13,
                      color: canNoShow ? theme.danger : theme.textMuted,
                    }}
                  >
                    Registrar Ausência
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Coluna Lateral: Tabela de Fila de Espera */}
        <View
          style={[
            styles.panel,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              flex: isWide ? 1 : undefined,
            },
          ]}
        >
          <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.panelTitle, { color: theme.text }]}>FILA DE ESPERA</Text>
            <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', fontSize: 14, color: theme.text }}>
              {counts.total}
            </Text>
          </View>

          <View>
            <View style={[styles.qTableHead, { borderBottomColor: theme.border, backgroundColor: theme.surfaceSubtle }]}>
              <Text style={[styles.microLabel, { color: theme.textMuted, flex: 1 }]}>CATEGORIA</Text>
              <Text style={[styles.microLabel, { color: theme.textMuted, width: 60, textAlign: 'right' }]}>
                FILA
              </Text>
            </View>

            {['SP', 'SE', 'SG'].map((type) => (
              <View
                key={type}
                style={[styles.qTableRow, { borderBottomColor: theme.border }]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <PriorityBadge type={type} showFull />
                  <Text style={{ fontSize: 11, color: theme.textMuted }}>
                    Referência TM: {TICKET_TYPES[type].varianceLabel}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 22,
                    fontWeight: '800',
                    color: theme.text,
                    width: 60,
                    textAlign: 'right',
                  }}
                >
                  {counts[type]}
                </Text>
              </View>
            ))}
          </View>

          <View style={[styles.ruleBox, { backgroundColor: theme.surfaceSubtle }]}>
            <Text style={[styles.microLabel, { color: theme.textMuted }]}>
              ORDEM DE CHAMADA ATIVA
            </Text>
            <Text style={{ fontSize: 12, color: theme.text, fontWeight: '600', marginTop: 4 }}>
              {queueSummary?.expectedNextSlot}
            </Text>
            <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>
              Regra de alternância: SP → SE ou SG. Todos os guichês atendem qualquer prioridade.
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stationHeader: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  pageTitle: {
    fontWeight: '800',
  },
  stationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  deskTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  workspace: {
    flexDirection: 'column',
    gap: 16,
  },
  workspaceWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  panel: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  panelHeader: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  panelTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  freeTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.xs,
    borderWidth: 1,
  },
  panelBody: {
    padding: 18,
    gap: 16,
  },
  ticketReadout: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  microLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  ticketCode: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  chronoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    borderWidth: 1,
  },
  stepperRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  stepNode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stepDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  timeGrid: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.sm,
    overflow: 'hidden',
  },
  timeCell: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
  },
  timeVal: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 3,
  },
  idleBox: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 6,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADII.sm,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  secondaryAction: {
    flex: 1,
    minWidth: 150,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qTableHead: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  qTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  ruleBox: {
    padding: 16,
  },
});
