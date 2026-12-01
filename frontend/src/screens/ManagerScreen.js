import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge } from '../components/StatusBadge';
import {
  exportCsvReport,
  formatDateTime,
  formatDuration,
  formatMinutes,
} from '../utils/formatters';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';

export function ManagerScreen() {
  const {
    theme,
    a11y,
    health,
    desks,
    shiftMode,
    simulateOutage,
    fetchManagerSnapshot,
    setShiftMode,
    toggleSimulatedOutage,
    addAttendant,
    toggleAttendantActive,
    addDesk,
    toggleDeskActive,
    resetDemoData,
    addToast,
  } = useTickets();

  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const [tab, setTab] = useState('overview');
  const [period, setPeriod] = useState('daily');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState({
    summary: null,
    detailed: [],
    audit: [],
    users: [],
    reconciliations: [],
  });

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [formErr, setFormErr] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchManagerSnapshot({
        period,
        type: typeFilter,
        query: searchQuery,
      });
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  }, [fetchManagerSnapshot, period, typeFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData, health.healthy]);

  const handleExportDetailed = async () => {
    await exportCsvReport(
      `nassauTickets-relatorio-${period}.csv`,
      ['Numeração', 'Tipo', 'Emissão', 'Atendimento', 'Guichê', 'Status'],
      snapshot.detailed.map((t) => [
        t.code,
        t.type,
        formatDateTime(t.issuedAt),
        t.reportAttendedAt ? formatDateTime(t.reportAttendedAt) : '',
        t.reportDeskLabel || '',
        t.discarded ? 'DESCARTADA' : t.status,
      ])
    );
    addToast('Exportação concluída', 'Arquivo CSV salvo com sucesso.', 'success');
  };

  const handleExportAudit = async () => {
    await exportCsvReport(
      `nassauTickets-auditoria-${period}.csv`,
      ['Atendente', 'Guichê', 'Senha', '1ª Chamada', '2ª Chamada', 'Início', 'Finalização', 'Status'],
      snapshot.audit.map((t) => [
        t.attendantName || '',
        t.deskNumber ? `Guichê ${String(t.deskNumber).padStart(2, '0')}` : '',
        t.code,
        t.firstCalledAt ? formatDateTime(t.firstCalledAt) : '',
        t.secondCalledAt ? formatDateTime(t.secondCalledAt) : '',
        t.startedAt ? formatDateTime(t.startedAt) : '',
        t.finishedAt ? formatDateTime(t.finishedAt) : '',
        t.status,
      ])
    );
    addToast('Exportação concluída', 'Auditoria CSV gerada com sucesso.', 'success');
  };

  const handleCreateUser = async () => {
    setFormErr('');
    if (!newName.trim() || !newEmail.trim()) {
      setFormErr('Informe nome completo e e-mail corporativo.');
      return;
    }
    const res = await addAttendant({ name: newName, email: newEmail, password: newPass });
    if (!res.ok) {
      setFormErr(res.error);
      return;
    }
    setNewName('');
    setNewEmail('');
    setNewPass('');
    loadData();
  };

  const summary = snapshot.summary;

  return (
    <View style={{ gap: 16 }}>
      {/* Header + Seletor de Período */}
      <View
        style={[
          styles.topCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.headerRow}>
          <View>
            <Text
              style={[
                styles.pageTitle,
                { color: theme.text, fontSize: scaleFont(19, a11y.fontScale) },
              ]}
            >
              Gestão Operacional e Relatórios
            </Text>
            <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
              Indicadores de atendimento, tempos médios (SLA), auditoria e cadastros da unidade
            </Text>
          </View>

          <View
            style={[
              styles.segment,
              { borderColor: theme.borderStrong, backgroundColor: theme.surfaceSubtle },
            ]}
          >
            {[
              { id: 'daily', label: 'Diário' },
              { id: 'monthly', label: 'Mensal' },
            ].map((p) => {
              const active = period === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setPeriod(p.id)}
                  style={[styles.segmentBtn, active && { backgroundColor: theme.navy }]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? theme.onNavy : theme.textSecondary,
                    }}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Abas com linha inferior limpa */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.tabsBar, { borderTopColor: theme.border }]}
        >
          {[
            { id: 'overview', label: 'Indicadores' },
            { id: 'detailed', label: 'Relatório Detalhado' },
            { id: 'audit', label: 'Auditoria' },
            { id: 'settings', label: 'Administração' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={[
                  styles.tabItem,
                  { borderBottomColor: active ? theme.primary : 'transparent' },
                ]}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: active ? '700' : '500',
                    color: active ? theme.text : theme.textSecondary,
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && !summary ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginVertical: 36 }} />
      ) : null}

      {/* ABA 1: INDICADORES */}
      {tab === 'overview' && summary && (
        <View style={{ gap: 16 }}>
          <View style={[styles.kpiStrip, isWide && styles.kpiStripWide]}>
            {[
              { label: 'SENHAS EMITIDAS', val: String(summary.totalIssued), sub: period === 'daily' ? 'Hoje' : 'Mês vigente' },
              { label: 'SENHAS ATENDIDAS', val: String(summary.totalAttended), sub: `Taxa de atendimento: ${summary.attendanceRate}%` },
              { label: 'TEMPO MÉDIO (TM)', val: formatMinutes(summary.avgAllSeconds), sub: 'Média dos atendimentos concluídos' },
              { label: 'TAXA DE ABANDONO', val: `${summary.abandonmentRate}%`, sub: `${summary.noShowCount} ausência(s) · Ref. histórica 5%` },
            ].map((kpi) => (
              <View
                key={kpi.label}
                style={[
                  styles.kpiBox,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.microLabel, { color: theme.textMuted }]}>{kpi.label}</Text>
                <Text
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 26,
                    fontWeight: '800',
                    color: theme.text,
                    marginVertical: 4,
                  }}
                >
                  {kpi.val}
                </Text>
                <Text style={{ fontSize: 12, color: theme.textSecondary }}>{kpi.sub}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.twoCol, isWide && styles.twoColWide]}>
            {/* Volume por Prioridade */}
            <View
              style={[
                styles.panel,
                { backgroundColor: theme.surface, borderColor: theme.border, flex: 1 },
              ]}
            >
              <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
                <Text style={[styles.panelTitle, { color: theme.text }]}>
                  VOLUME POR CATEGORIA
                </Text>
              </View>
              <View style={{ padding: 18, gap: 14 }}>
                {(summary.byType || []).map((row) => {
                  const pct = row.issued > 0 ? Math.round((row.attended / row.issued) * 100) : 0;
                  const fill =
                    row.type === 'SP' ? theme.sp : row.type === 'SE' ? theme.se : theme.sg;
                  return (
                    <View key={row.type} style={{ gap: 6 }}>
                      <View style={styles.rowBetween}>
                        <PriorityBadge type={row.type} showFull />
                        <Text style={{ fontFamily: MONO_FONT, fontSize: 12, fontWeight: '700', color: theme.text }}>
                          {row.attended} / {row.issued} ({pct}%)
                        </Text>
                      </View>
                      <View style={[styles.barTrack, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
                        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: fill }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* SLA de Tempo Médio */}
            <View
              style={[
                styles.panel,
                { backgroundColor: theme.surface, borderColor: theme.border, flex: 1 },
              ]}
            >
              <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
                <Text style={[styles.panelTitle, { color: theme.text }]}>
                  TEMPO MÉDIO vs. REFERÊNCIA CLÍNICA
                </Text>
              </View>
              <View>
                {(summary.byType || []).map((row) => (
                  <View
                    key={row.type}
                    style={[styles.dataRow, { borderBottomColor: theme.border }]}
                  >
                    <PriorityBadge type={row.type} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', color: theme.text, fontSize: 14 }}>
                        {row.attended > 0 ? formatMinutes(row.avgSeconds) : '—'}
                      </Text>
                      <Text style={{ fontSize: 11, color: theme.textMuted }}>
                        {row.varianceLabel}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.slaTag,
                        {
                          backgroundColor: row.withinSla ? theme.successBg : theme.warningBg,
                          borderColor: row.withinSla ? theme.successBorder : theme.warningBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: row.withinSla ? theme.success : theme.warning,
                        }}
                      >
                        {row.withinSla ? 'CONFORME' : 'ACIMA'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Desempenho por Colaborador */}
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.panelTitle, { color: theme.text }]}>
                PRODUTIVIDADE POR ATENDENTE
              </Text>
            </View>
            <View>
              {(summary.attendantPerformance || []).length === 0 ? (
                <Text style={{ padding: 18, color: theme.textMuted, fontSize: 13 }}>
                  Nenhum atendimento concluído neste período.
                </Text>
              ) : (
                (summary.attendantPerformance || []).map((aa) => (
                  <View
                    key={aa.name}
                    style={[styles.dataRow, { borderBottomColor: theme.border }]}
                  >
                    <Text style={{ fontWeight: '700', color: theme.text, flex: 1, fontSize: 13 }}>
                      {aa.name}
                    </Text>
                    <Text style={{ fontFamily: MONO_FONT, fontSize: 13, color: theme.textSecondary }}>
                      {aa.count} atendimento(s) · TM {formatDuration(aa.avgSec)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </View>
      )}

      {/* ABA 2: RELATÓRIO DETALHADO */}
      {tab === 'detailed' && (
        <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.filterBar, { borderBottomColor: theme.border }]}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Filtrar por senha ou colaborador..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  flex: 1,
                  minWidth: 180,
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.borderStrong,
                  color: theme.text,
                },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {['ALL', 'SP', 'SE', 'SG'].map((tp) => (
                <Pressable
                  key={tp}
                  onPress={() => setTypeFilter(tp)}
                  style={[
                    styles.filterBtn,
                    {
                      backgroundColor: typeFilter === tp ? theme.navy : theme.surfaceSubtle,
                      borderColor: typeFilter === tp ? theme.navy : theme.borderStrong,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: typeFilter === tp ? theme.onNavy : theme.text,
                    }}
                  >
                    {tp === 'ALL' ? 'Todos' : tp}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={handleExportDetailed}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="download-outline" size={15} color={theme.onPrimary} />
              <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 12 }}>
                Exportar CSV
              </Text>
            </Pressable>
          </View>

          <View>
            {snapshot.detailed.map((t) => (
              <View key={t.id} style={[styles.ledgerRow, { borderBottomColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', fontSize: 14, color: theme.text }}>
                      {t.code}
                    </Text>
                    <PriorityBadge type={t.type} />
                    {t.reconciledFromOutage && (
                      <View style={[styles.slaTag, { backgroundColor: theme.warningBg, borderColor: theme.warningBorder }]}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: theme.warning }}>PÓS-QUEDA</Text>
                      </View>
                    )}
                  </View>
                  <StatusBadge status={t.status} discarded={t.discarded} />
                </View>

                <View style={styles.ledgerMeta}>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 12, color: theme.textSecondary }}>
                    Emissão: {formatDateTime(t.issuedAt)}
                  </Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 12, color: theme.textSecondary }}>
                    Atendimento: {t.reportAttendedAt ? formatDateTime(t.reportAttendedAt) : ''}
                  </Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 12, color: theme.textSecondary }}>
                    Guichê: {t.reportDeskLabel || ''}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* ABA 3: AUDITORIA */}
      {tab === 'audit' && (
        <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.panelTitle, { color: theme.text }]}>
              REGISTRO DE AUDITORIA DE ATENDIMENTOS
            </Text>
            <Pressable
              onPress={handleExportAudit}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="download-outline" size={15} color={theme.onPrimary} />
              <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 12 }}>
                Exportar CSV
              </Text>
            </Pressable>
          </View>

          <View>
            {snapshot.audit.map((t) => (
              <View key={t.id} style={[styles.ledgerRow, { borderBottomColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', color: theme.text, fontSize: 14 }}>
                    {t.code} · {t.deskNumber ? `Guichê ${String(t.deskNumber).padStart(2, '0')}` : '—'}
                  </Text>
                  <StatusBadge status={t.status} />
                </View>
                <Text style={{ fontSize: 13, fontWeight: '600', color: theme.text, marginTop: 4 }}>
                  Atendente: {t.attendantName || '—'}{t.reconciledFromOutage ? ' · Reconciliado pós-queda' : ''}
                </Text>
                <View style={styles.ledgerMeta}>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textSecondary }}>
                    1ª Chamada: {formatDateTime(t.firstCalledAt)}
                  </Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textSecondary }}>
                    2ª Chamada: {t.secondCalledAt ? formatDateTime(t.secondCalledAt) : '—'}
                  </Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textSecondary }}>
                    Início: {t.startedAt ? formatDateTime(t.startedAt) : '—'}
                  </Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textSecondary }}>
                    Fim: {t.finishedAt ? formatDateTime(t.finishedAt) : '—'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* ABA 4: ADMINISTRAÇÃO */}
      {tab === 'settings' && (
        <View style={{ gap: 16 }}>
          {/* Controle de Expediente e Contingência */}
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.panelTitle, { color: theme.text }]}>
                PARÂMETROS DE EXPEDIENTE E CONTINGÊNCIA
              </Text>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: health.healthy ? theme.success : theme.warning }}>
                {health.healthy ? `SERVIDOR ONLINE (${health.latencyMs ?? 0}ms)` : 'CONTINGÊNCIA ATIVA'}
              </Text>
            </View>

            <View style={{ padding: 18, gap: 14 }}>
              <View style={{ gap: 8 }}>
                <Text style={[styles.microLabel, { color: theme.textMuted }]}>
                  JANELA DE EXPEDIENTE (OFICIAL: 07:00 ÀS 17:00)
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { id: 'simulated_open', label: 'Aberto (Homologação)' },
                    { id: 'real', label: 'Horário Real do Servidor' },
                    { id: 'simulated_closed', label: 'Encerrar Turno (Descartar Fila)' },
                  ].map((m) => (
                    <Pressable
                      key={m.id}
                      onPress={() => setShiftMode(m.id)}
                      style={[
                        styles.filterBtn,
                        {
                          backgroundColor: shiftMode === m.id ? theme.navy : theme.surfaceSubtle,
                          borderColor: shiftMode === m.id ? theme.navy : theme.borderStrong,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: shiftMode === m.id ? theme.onNavy : theme.text,
                        }}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Pressable
                  onPress={() => toggleSimulatedOutage()}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: simulateOutage ? theme.success : theme.danger },
                  ]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                    {simulateOutage ? 'Restabelecer Comunicação' : 'Testar Contingência (Queda de Servidor)'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={async () => {
                    await resetDemoData();
                    loadData();
                  }}
                  style={[
                    styles.filterBtn,
                    { backgroundColor: theme.surface, borderColor: theme.borderStrong },
                  ]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                    Reinicializar Base de Homologação
                  </Text>
                </Pressable>
              </View>

              {/* Histórico de Reconciliações Pós-Queda do Banco */}
              <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 14, gap: 8 }}>
                <Text style={[styles.microLabel, { color: theme.textMuted }]}>
                  HISTÓRICO DE ATUALIZAÇÃO DO BANCO PÓS-QUEDA
                </Text>
                {(snapshot.reconciliations || []).length === 0 ? (
                  <Text style={{ fontSize: 12, color: theme.textMuted }}>
                    Nenhuma reconciliação pós-queda registrada ainda. Ao simular queda, chamar senhas e restabelecer o banco, as senhas chamadas na inatividade serão removidas da fila e registradas aqui.
                  </Text>
                ) : (
                  (snapshot.reconciliations || []).map((rec) => (
                    <View
                      key={rec.id}
                      style={[
                        styles.ledgerRow,
                        {
                          borderWidth: 1,
                          borderColor: theme.border,
                          borderRadius: RADII.sm,
                          backgroundColor: theme.surfaceSubtle,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                        },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={{ fontFamily: MONO_FONT, fontWeight: '700', fontSize: 12, color: theme.text }}>
                          {formatDateTime(rec.reconciledAt)}
                        </Text>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: theme.success }}>
                          {rec.removedFromQueueCount} retirada(s) da fila · {rec.emittedSyncedCount} emissão(ões)
                        </Text>
                      </View>
                      {rec.removedTicketCodes && rec.removedTicketCodes.length > 0 && (
                        <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textSecondary, marginTop: 4 }}>
                          Senhas retiradas da fila: {rec.removedTicketCodes.join(', ')}
                        </Text>
                      )}
                      <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 2 }}>
                        Responsável: {rec.actorName}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            </View>
          </View>

          {/* Cadastro de Atendentes */}
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.panelTitle, { color: theme.text }]}>
                EQUIPE DE ATENDIMENTO
              </Text>
            </View>

            <View style={{ padding: 18, gap: 12 }}>
              {!!formErr && (
                <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>{formErr}</Text>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <TextInput
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="Nome completo"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    { flex: 1, minWidth: 160, backgroundColor: theme.surfaceSubtle, borderColor: theme.borderStrong, color: theme.text },
                  ]}
                />
                <TextInput
                  value={newEmail}
                  onChangeText={setNewEmail}
                  placeholder="colaborador@nassautickets.com"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    { flex: 1, minWidth: 160, backgroundColor: theme.surfaceSubtle, borderColor: theme.borderStrong, color: theme.text },
                  ]}
                />
                <TextInput
                  value={newPass}
                  onChangeText={setNewPass}
                  placeholder="Senha inicial"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    { width: 135, backgroundColor: theme.surfaceSubtle, borderColor: theme.borderStrong, color: theme.text },
                  ]}
                />
                <Pressable
                  onPress={handleCreateUser}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                >
                  <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 12 }}>
                    Cadastrar
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={{ borderTopWidth: 1, borderTopColor: theme.border }}>
              {snapshot.users.map((u) => (
                <View key={u.id} style={[styles.dataRow, { borderBottomColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: theme.text, fontSize: 13 }}>{u.name}</Text>
                    <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textMuted }}>
                      {u.email} · {u.role === 'GESTOR' ? 'GESTOR (ÚNICO)' : 'ATENDENTE'}
                    </Text>
                  </View>
                  {u.role === 'GESTOR' ? (
                    <Text style={{ fontSize: 11, color: theme.textMuted }}>Perfil protegido</Text>
                  ) : (
                    <Pressable
                      onPress={async () => {
                        await toggleAttendantActive(u.id);
                        loadData();
                      }}
                      style={[
                        styles.filterBtn,
                        { backgroundColor: theme.surface, borderColor: theme.borderStrong },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                        {u.active ? 'Desativar' : 'Reativar'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          </View>

          {/* Guichês */}
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.panelHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.panelTitle, { color: theme.text }]}>
                GUICHÊS DE RECEPÇÃO
              </Text>
              <Pressable
                onPress={addDesk}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 12 }}>
                  + Adicionar Guichê
                </Text>
              </Pressable>
            </View>

            <View style={{ padding: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {desks.map((d) => (
                <View
                  key={d.number}
                  style={[
                    styles.deskCard,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', color: theme.text, fontSize: 13 }}>
                    {d.label}
                  </Text>
                  <Pressable
                    onPress={() => toggleDeskActive(d.number)}
                    style={[
                      styles.slaTag,
                      {
                        backgroundColor: d.active ? theme.successBg : theme.dangerBg,
                        borderColor: d.active ? theme.successBorder : theme.dangerBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: d.active ? theme.success : theme.danger,
                      }}
                    >
                      {d.active ? 'ATIVO' : 'INATIVO'}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerRow: {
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
  segment: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.sm,
    overflow: 'hidden',
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  tabsBar: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    borderTopWidth: 1,
  },
  tabItem: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 2.5,
  },
  kpiStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiStripWide: {
    flexWrap: 'nowrap',
  },
  kpiBox: {
    flex: 1,
    minWidth: 160,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 16,
  },
  microLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  twoCol: {
    flexDirection: 'column',
    gap: 16,
  },
  twoColWide: {
    flexDirection: 'row',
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
    letterSpacing: 0.8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  barTrack: {
    height: 8,
    borderRadius: 2,
    borderWidth: 1,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  slaTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.xs,
    borderWidth: 1,
  },
  filterBar: {
    padding: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
  },
  filterBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADII.sm,
  },
  ledgerRow: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  ledgerMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 6,
  },
  deskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
});
