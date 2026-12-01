import React, { useEffect, useRef, useState } from 'react';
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
import { ClinicalCross } from '../components/ClinicalCross';
import { StatusBadge } from '../components/StatusBadge';
import { TICKET_STATES, TICKET_TYPES } from '../utils/ticketRules';
import { announceTicketCall } from '../utils/speech';
import { formatShortTime, formatTime } from '../utils/formatters';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';

const QUICK_OPERATORS = [
  { label: 'Ana Paula', role: 'Atendente', email: 'ana.silva@nassautickets.com', pass: 'atendente123' },
  { label: 'Carlos Lima', role: 'Atendente', email: 'carlos.lima@nassautickets.com', pass: 'atendente123' },
  { label: 'Mariana Costa', role: 'Coordenação', email: 'gestor@nassautickets.com', pass: 'gestor123' },
];

export function PanelScreen({ kioskMode, onToggleKiosk, onOpenLogin }) {
  const {
    theme,
    a11y,
    now,
    isOpen,
    recentCalls,
    queueSummary,
    desks,
    currentUser,
    selectedDesk,
    setSelectedDesk,
    login,
    callNextTicket,
    recallTicket,
    startService,
    finishService,
    markNoShow,
  } = useTickets();

  const { width } = useWindowDimensions();
  const isWide = width >= 960;

  const [muted, setMuted] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Exibe estritamente as 5 últimas senhas chamadas; nunca exibe a próxima da fila.
  const calls = (recentCalls || []).slice(0, 5);
  const currentCall = calls[0] || null;
  const callVoiceKey = currentCall
    ? `${currentCall.code}|${currentCall.deskNumber}|${currentCall.isLastCall ? '2' : '1'}`
    : null;
  const lastSpokenRef = useRef(callVoiceKey);

  useEffect(() => {
    if (!currentCall || !callVoiceKey) return;
    if (lastSpokenRef.current !== callVoiceKey) {
      lastSpokenRef.current = callVoiceKey;
      announceTicketCall(currentCall, {
        isLastCall: currentCall.isLastCall,
        muted,
      });
    }
  }, [currentCall, callVoiceKey, muted]);

  const activeDesks = desks.filter((d) => d.active);
  const activeDeskTicket = queueSummary?.activeByDesk?.[String(selectedDesk)] || null;
  const waiting = queueSummary?.counts || { total: 0, SP: 0, SE: 0, SG: 0 };

  const runAction = async (fn) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await fn();
    } finally {
      setBusyAction(false);
    }
  };

  const priorityStripColor = currentCall
    ? currentCall.type === 'SP'
      ? '#DC2626'
      : currentCall.type === 'SE'
      ? '#14B8A6'
      : '#64748B'
    : theme.primary;

  const canCallNext = !activeDeskTicket && isOpen && waiting.total > 0;
  const canStart =
    activeDeskTicket?.status === TICKET_STATES.CHAMADA ||
    activeDeskTicket?.status === TICKET_STATES.CHAMADA_NOVAMENTE;
  const canRecall = activeDeskTicket?.status === TICKET_STATES.CHAMADA;
  const canFinish = activeDeskTicket?.status === TICKET_STATES.EM_ATENDIMENTO;
  const canNoShow = activeDeskTicket?.status === TICKET_STATES.CHAMADA_NOVAMENTE;

  return (
    <View style={styles.root}>
      {/* Quadro Principal do Painel Hospitalar */}
      <View
        style={[
          styles.tvFrame,
          { backgroundColor: theme.surface, borderColor: theme.borderStrong },
        ]}
      >
        {/* Cabeçalho institucional do monitor da sala de espera */}
        <View
          style={[
            styles.tvHeader,
            { backgroundColor: theme.surfaceSubtle, borderBottomColor: theme.border },
          ]}
        >
          <View style={styles.tvHeaderLeft}>
            <ClinicalCross
              size={24}
              bg={theme.isHighContrast ? '#FFD60A' : theme.primary}
              color={theme.isHighContrast ? '#000000' : '#FFFFFF'}
            />
            <View>
              <Text style={[styles.tvUnitTitle, { color: theme.text }]}>
                PAINEL DE CHAMADAS · SALA DE ESPERA
              </Text>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                Laboratório de Análises Clínicas ·{' '}
                {isOpen ? 'Atendimento em curso (07h às 17h)' : 'Expediente encerrado'}
              </Text>
            </View>
          </View>

          <View style={styles.tvHeaderRight}>
            <View style={styles.clockBlock}>
              <Text
                style={[
                  styles.clockValue,
                  {
                    color: theme.isHighContrast ? '#FFD60A' : theme.navy,
                    fontSize: scaleFont(20, a11y.fontScale),
                  },
                ]}
              >
                {formatTime(now.toISOString())}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                {now.toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })}
              </Text>
            </View>

            <View style={styles.tvIconGroup}>
              <Pressable
                onPress={() => setMuted((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={muted ? 'Ativar áudio' : 'Silenciar áudio'}
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: muted ? theme.surface : theme.primarySoft,
                    borderColor: muted ? theme.borderStrong : theme.primaryBorder,
                  },
                ]}
              >
                <Ionicons
                  name={muted ? 'volume-mute-outline' : 'volume-high-outline'}
                  size={16}
                  color={muted ? theme.textMuted : theme.primary}
                />
              </Pressable>

              {currentCall && (
                <Pressable
                  onPress={() =>
                    announceTicketCall(currentCall, {
                      isLastCall: currentCall.isLastCall,
                      muted: false,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Repetir chamada sonora"
                  style={[
                    styles.iconBtn,
                    { backgroundColor: theme.surface, borderColor: theme.borderStrong },
                  ]}
                >
                  <Ionicons name="refresh-outline" size={16} color={theme.text} />
                </Pressable>
              )}

              <Pressable
                onPress={onToggleKiosk}
                accessibilityRole="button"
                style={[
                  styles.fullscreenBtn,
                  { backgroundColor: theme.surface, borderColor: theme.borderStrong },
                ]}
              >
                <Ionicons
                  name={kioskMode ? 'contract-outline' : 'expand-outline'}
                  size={15}
                  color={theme.text}
                />
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>
                  {kioskMode ? 'Sair TV' : 'Tela Cheia'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Corpo dividido: Chamada Atual (Esquerda) + Tabela Últimas 5 Chamadas (Direita) */}
        <View style={[styles.tvBody, isWide && styles.tvBodyWide]}>
          {/* Área de Destaque da Chamada Atual */}
          <View
            accessibilityLiveRegion="assertive"
            style={[
              styles.callStage,
              {
                backgroundColor: theme.panelBg,
                borderLeftColor: priorityStripColor,
                flex: isWide ? 1.55 : undefined,
              },
            ]}
          >
            {currentCall ? (
              <>
                <View style={styles.stageTop}>
                  <Text style={[styles.stageOverline, { color: theme.panelMuted }]}>
                    CHAMADA ATUAL
                  </Text>
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 13,
                      fontWeight: '700',
                      color: theme.panelMuted,
                    }}
                  >
                    {formatTime(currentCall.calledAt)}
                  </Text>
                </View>

                {currentCall.isLastCall && (
                  <View style={styles.lastCallStrip}>
                    <Ionicons name="alert-circle" size={16} color="#451A03" />
                    <Text style={styles.lastCallStripText}>
                      ÚLTIMA CHAMADA — COMPAREÇA AO GUICHÊ INDICADO
                    </Text>
                  </View>
                )}

                <View style={styles.stageCenter}>
                  <Text
                    adjustsFontSizeToFit
                    numberOfLines={1}
                    style={[
                      styles.ticketHeroCode,
                      {
                        color: theme.panelText,
                        fontSize: scaleFont(isWide ? 72 : 42, a11y.fontScale),
                      },
                    ]}
                  >
                    {currentCall.code}
                  </Text>
                  <Text
                    style={[
                      styles.ticketHeroCategory,
                      {
                        color: theme.panelMuted,
                        fontSize: scaleFont(isWide ? 22 : 16, a11y.fontScale),
                      },
                    ]}
                  >
                    {TICKET_TYPES[currentCall.type]?.label || currentCall.type}
                  </Text>
                </View>

                <View
                  style={[
                    styles.deskCallout,
                    { backgroundColor: theme.panelDeskBg },
                  ]}
                >
                  <View>
                    <Text
                      style={[
                        styles.deskCalloutOverline,
                        { color: theme.panelDeskText },
                      ]}
                    >
                      DIRIJA-SE AO
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        color: theme.panelDeskText,
                        opacity: 0.72,
                        marginTop: 2,
                      }}
                    >
                      Recepção · Atendimento Geral e Prioritário
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.deskCalloutNumber,
                      {
                        color: theme.panelDeskText,
                        fontSize: scaleFont(isWide ? 44 : 28, a11y.fontScale),
                      },
                    ]}
                  >
                    GUICHÊ {String(currentCall.deskNumber).padStart(2, '0')}
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.emptyStage}>
                <Text style={[styles.emptyStageTitle, { color: theme.panelText }]}>
                  Aguardando próxima chamada
                </Text>
                <Text style={[styles.emptyStageSub, { color: theme.panelMuted }]}>
                  A senha e o guichê de atendimento serão exibidos automaticamente neste painel.
                </Text>
              </View>
            )}
          </View>

          {/* Coluna Direita: Tabela Limpa das Últimas 5 Chamadas */}
          <View
            style={[
              styles.historyPane,
              {
                backgroundColor: theme.surface,
                borderTopWidth: isWide ? 0 : 1,
                borderLeftWidth: isWide ? 1 : 0,
                borderColor: theme.border,
                flex: isWide ? 1 : undefined,
              },
            ]}
          >
            <View
              style={[
                styles.historyPaneHeader,
                { borderBottomColor: theme.border, backgroundColor: theme.surfaceSubtle },
              ]}
            >
              <Text style={[styles.historyPaneTitle, { color: theme.text }]}>
                ÚLTIMAS CHAMADAS
              </Text>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 12, fontWeight: '700', color: theme.textMuted }}>
                {calls.length}/5
              </Text>
            </View>

            {/* Cabeçalho de colunas */}
            <View
              style={[
                styles.tableHead,
                { borderBottomColor: theme.border },
              ]}
            >
              <Text style={[styles.colHead, { color: theme.textMuted, flex: 1.5 }]}>SENHA</Text>
              <Text style={[styles.colHead, { color: theme.textMuted, width: 78, textAlign: 'center' }]}>
                GUICHÊ
              </Text>
              <Text style={[styles.colHead, { color: theme.textMuted, width: 64, textAlign: 'right' }]}>
                HORA
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              {calls.length === 0 ? (
                <View style={{ padding: 28, alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, color: theme.textMuted }}>
                    Nenhuma chamada registrada hoje.
                  </Text>
                </View>
              ) : (
                calls.map((call, idx) => {
                  const strip =
                    call.type === 'SP'
                      ? theme.sp
                      : call.type === 'SE'
                      ? theme.se
                      : theme.sg;
                  const isFirst = idx === 0;
                  return (
                    <View
                      key={call.eventId}
                      style={[
                        styles.historyRow,
                        {
                          borderBottomColor: theme.border,
                          borderLeftColor: strip,
                          backgroundColor: isFirst ? theme.primarySoft : theme.surface,
                        },
                      ]}
                    >
                      <View style={{ flex: 1.5 }}>
                        <Text
                          style={[
                            styles.rowCode,
                            {
                              color: theme.text,
                              fontSize: scaleFont(16, a11y.fontScale),
                            },
                          ]}
                        >
                          {call.code}
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 2 }}>
                          {TICKET_TYPES[call.type]?.shortLabel || call.type}
                          {call.isLastCall ? ' · Última chamada' : ''}
                        </Text>
                      </View>

                      <Text
                        style={[
                          styles.rowDesk,
                          {
                            color: theme.isHighContrast ? '#FFD60A' : theme.navy,
                            fontSize: scaleFont(17, a11y.fontScale),
                          },
                        ]}
                      >
                        {String(call.deskNumber).padStart(2, '0')}
                      </Text>

                      <Text style={[styles.rowTime, { color: theme.textMuted }]}>
                        {formatShortTime(call.calledAt)}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>

            <View style={[styles.paneFoot, { borderTopColor: theme.border }]}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                Sequência dinâmica: a próxima senha é definida no momento da chamada.
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Barra Compacta de Chamada Rápida (oculta em Tela Cheia) */}
      {!kioskMode && (
        <View
          style={[
            styles.controlDock,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderStrong,
              borderTopColor: theme.primary,
            },
          ]}
        >
          <View style={styles.dockTopRow}>
            <View style={styles.dockIdentity}>
              <Text style={[styles.dockLabel, { color: theme.text }]}>
                CONTROLE RÁPIDO DE CHAMADA
              </Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                {currentUser
                  ? `Operador: ${currentUser.name}`
                  : 'Identifique um operador para chamar senhas diretamente desta tela'}
              </Text>
            </View>

            {/* Contadores discretos de fila */}
            <View style={styles.queueStrip}>
              <Text style={[styles.queueItem, { color: theme.textMuted }]}>
                FILA:{' '}
                <Text style={{ color: theme.text, fontWeight: '800' }}>{waiting.total}</Text>
              </Text>
              <Text style={[styles.queueSep, { color: theme.borderStrong }]}>|</Text>
              <Text style={[styles.queueItem, { color: theme.sp }]}>SP {waiting.SP}</Text>
              <Text style={[styles.queueItem, { color: theme.se }]}>SE {waiting.SE}</Text>
              <Text style={[styles.queueItem, { color: theme.sg }]}>SG {waiting.SG}</Text>
            </View>
          </View>

          {!currentUser ? (
            <View style={styles.operatorBar}>
              {QUICK_OPERATORS.map((op) => (
                <Pressable
                  key={op.email}
                  onPress={() => runAction(() => login(op.email, op.pass))}
                  accessibilityRole="button"
                  style={[
                    styles.opChip,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.borderStrong },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text }}>
                    {op.label}
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.textMuted }}>{op.role}</Text>
                </Pressable>
              ))}
              <Pressable
                onPress={onOpenLogin}
                accessibilityRole="button"
                style={[
                  styles.opChip,
                  { backgroundColor: theme.surface, borderColor: theme.primary },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.primary }}>
                  Outro operador...
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.dockActionBar}>
              {/* Seletor segmentado de guichê */}
              <View
                style={[
                  styles.deskSegment,
                  { borderColor: theme.borderStrong, backgroundColor: theme.surfaceSubtle },
                ]}
              >
                {activeDesks.map((d) => {
                  const active = Number(selectedDesk) === Number(d.number);
                  return (
                    <Pressable
                      key={d.number}
                      onPress={() => setSelectedDesk(d.number)}
                      style={[
                        styles.deskSegBtn,
                        active && { backgroundColor: theme.navy },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? theme.onNavy : theme.textSecondary,
                        }}
                      >
                        G{String(d.number).padStart(2, '0')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Ações contextuais */}
              {!activeDeskTicket ? (
                <Pressable
                  disabled={!canCallNext || busyAction}
                  onPress={() => runAction(() => callNextTicket(selectedDesk))}
                  accessibilityRole="button"
                  style={[
                    styles.callPrimaryBtn,
                    {
                      backgroundColor: theme.primary,
                      opacity: canCallNext && !busyAction ? 1 : 0.45,
                    },
                  ]}
                >
                  <Ionicons name="megaphone-outline" size={18} color={theme.onPrimary} />
                  <Text style={[styles.callPrimaryText, { color: theme.onPrimary }]}>
                    Chamar Próxima Senha · Guichê {String(selectedDesk).padStart(2, '0')}
                  </Text>
                </Pressable>
              ) : (
                <View style={styles.activeControls}>
                  <View style={styles.activeTicketInline}>
                    <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', fontSize: 15, color: theme.text }}>
                      {activeDeskTicket.code}
                    </Text>
                    <StatusBadge status={activeDeskTicket.status} />
                  </View>

                  <View style={styles.inlineBtns}>
                    <Pressable
                      disabled={!canStart || busyAction}
                      onPress={() => runAction(() => startService(activeDeskTicket.id))}
                      style={[
                        styles.dockBtn,
                        { backgroundColor: theme.primary, opacity: canStart ? 1 : 0.35 },
                      ]}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 13 }}>
                        Iniciar
                      </Text>
                    </Pressable>

                    <Pressable
                      disabled={!canRecall || busyAction}
                      onPress={() => runAction(() => recallTicket(activeDeskTicket.id))}
                      style={[
                        styles.dockBtn,
                        {
                          backgroundColor: theme.surface,
                          borderWidth: 1,
                          borderColor: theme.warningStrong,
                          opacity: canRecall ? 1 : 0.35,
                        },
                      ]}
                    >
                      <Text style={{ color: theme.warning, fontWeight: '700', fontSize: 13 }}>
                        Chamar Novamente
                      </Text>
                    </Pressable>

                    <Pressable
                      disabled={!canFinish || busyAction}
                      onPress={() => runAction(() => finishService(activeDeskTicket.id))}
                      style={[
                        styles.dockBtn,
                        { backgroundColor: theme.success, opacity: canFinish ? 1 : 0.35 },
                      ]}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                        Finalizar
                      </Text>
                    </Pressable>

                    <Pressable
                      disabled={!canNoShow || busyAction}
                      onPress={() => runAction(() => markNoShow(activeDeskTicket.id))}
                      style={[
                        styles.dockBtn,
                        {
                          backgroundColor: theme.surface,
                          borderWidth: 1,
                          borderColor: theme.danger,
                          opacity: canNoShow ? 1 : 0.35,
                        },
                      ]}
                    >
                      <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 13 }}>
                        Ausente
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  tvFrame: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tvHeader: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  tvHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tvUnitTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  tvHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  clockBlock: {
    alignItems: 'flex-end',
  },
  clockValue: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
  },
  tvIconGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  tvBody: {
    flexDirection: 'column',
  },
  tvBodyWide: {
    flexDirection: 'row',
    minHeight: 420,
  },
  callStage: {
    borderLeftWidth: 6,
    padding: 28,
    justifyContent: 'space-between',
    minHeight: 340,
  },
  stageTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stageOverline: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  lastCallStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FDE68A',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADII.xs,
    marginTop: 12,
  },
  lastCallStripText: {
    color: '#451A03',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.8,
  },
  stageCenter: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  ticketHeroCode: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  ticketHeroCategory: {
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
  deskCallout: {
    borderRadius: RADII.sm,
    paddingHorizontal: 22,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  deskCalloutOverline: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  deskCalloutNumber: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
  },
  emptyStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyStageTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  emptyStageSub: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 380,
  },
  historyPane: {
    justifyContent: 'space-between',
  },
  historyPaneHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  historyPaneTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  colHead: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderLeftWidth: 3,
  },
  rowCode: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
  },
  rowDesk: {
    width: 78,
    textAlign: 'center',
    fontFamily: MONO_FONT,
    fontWeight: '800',
  },
  rowTime: {
    width: 64,
    textAlign: 'right',
    fontFamily: MONO_FONT,
    fontSize: 12,
  },
  paneFoot: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  controlDock: {
    borderRadius: RADII.md,
    borderWidth: 1,
    borderTopWidth: 3,
    padding: 14,
    gap: 12,
  },
  dockTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  dockIdentity: {
    gap: 2,
  },
  dockLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  queueStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  queueItem: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  queueSep: {
    fontSize: 12,
  },
  operatorBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  opChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  dockActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  deskSegment: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.sm,
    overflow: 'hidden',
  },
  deskSegBtn: {
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  callPrimaryBtn: {
    flex: 1,
    minWidth: 240,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: RADII.sm,
  },
  callPrimaryText: {
    fontWeight: '700',
    fontSize: 14,
  },
  activeControls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  activeTicketInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dockBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
