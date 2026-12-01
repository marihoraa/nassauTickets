import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { ClinicalCross } from '../components/ClinicalCross';
import { TICKET_TYPES } from '../utils/ticketRules';
import { TicketReceiptModal } from '../components/TicketReceiptModal';
import { formatShortTime } from '../utils/formatters';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';

const OPTIONS = [
  { type: 'SP', icon: 'accessibility-outline' },
  { type: 'SE', icon: 'document-text-outline' },
  { type: 'SG', icon: 'people-outline' },
];

export function TotemScreen({ kioskMode, onToggleKiosk }) {
  const { theme, a11y, now, isOpen, emitTicket } = useTickets();
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const [issuedTicket, setIssuedTicket] = useState(null);
  const [emitting, setEmitting] = useState(false);

  const handleEmit = async (type) => {
    if (emitting || !isOpen) return;
    setEmitting(true);
    try {
      const created = await emitTicket(type);
      if (created) setIssuedTicket(created);
    } finally {
      setEmitting(false);
    }
  };

  return (
    <View style={styles.shell}>
      <View
        style={[
          styles.kioskFrame,
          { backgroundColor: theme.surface, borderColor: theme.borderStrong },
        ]}
      >
        {/* Cabeçalho institucional limpo do Totem */}
        <View
          style={[
            styles.kioskHeader,
            { borderBottomColor: theme.border, backgroundColor: theme.surfaceSubtle },
          ]}
        >
          <View style={styles.unitRow}>
            <ClinicalCross
              size={28}
              bg={theme.isHighContrast ? '#FFD60A' : theme.primary}
              color={theme.isHighContrast ? '#000000' : '#FFFFFF'}
            />
            <View>
              <Text style={[styles.unitName, { color: theme.text }]}>
                LABORATÓRIO DE ANÁLISES CLÍNICAS
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Recepção · Emissão de Senha
              </Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <Text style={[styles.clock, { color: theme.text }]}>
              {formatShortTime(now.toISOString())}
            </Text>
            <Pressable
              onPress={onToggleKiosk}
              accessibilityRole="button"
              style={[
                styles.modeBtn,
                { borderColor: theme.borderStrong, backgroundColor: theme.surface },
              ]}
            >
              <Ionicons
                name={kioskMode ? 'contract-outline' : 'expand-outline'}
                size={14}
                color={theme.text}
              />
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                {kioskMode ? 'Sair' : 'Tela Cheia'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Instrução direta ao paciente */}
        <View style={styles.promptBlock}>
          <Text
            style={[
              styles.promptTitle,
              { color: theme.text, fontSize: scaleFont(isWide ? 28 : 22, a11y.fontScale) },
            ]}
          >
            Selecione o tipo de atendimento
          </Text>
          <Text style={[styles.promptSub, { color: theme.textSecondary }]}>
            Toque na opção correspondente para emitir sua senha e aguarde a chamada no painel.
          </Text>
        </View>

        {!isOpen && (
          <View
            accessibilityRole="alert"
            style={[
              styles.closedNotice,
              { backgroundColor: theme.warningBg, borderColor: theme.warningBorder },
            ]}
          >
            <Ionicons name="time-outline" size={20} color={theme.warning} />
            <Text style={{ fontSize: 13, color: theme.warning, flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>Emissão encerrada. </Text>
              O horário de atendimento da recepção é das 07:00 às 17:00.
            </Text>
          </View>
        )}

        {/* Opções clínicas com área de toque ampla */}
        <View style={styles.optionsStack}>
          {OPTIONS.map(({ type, icon }) => {
            const meta = TICKET_TYPES[type];
            const accent =
              type === 'SP' ? theme.sp : type === 'SE' ? theme.se : theme.sg;
            const softBg =
              type === 'SP' ? theme.spBg : type === 'SE' ? theme.seBg : theme.sgBg;

            return (
              <Pressable
                key={type}
                disabled={!isOpen || emitting}
                onPress={() => handleEmit(type)}
                accessibilityRole="button"
                accessibilityLabel={`${meta.label}. ${meta.description}`}
                style={({ pressed }) => [
                  styles.optionTile,
                  {
                    backgroundColor: pressed ? theme.surfaceSubtle : theme.surface,
                    borderColor: pressed ? accent : theme.borderStrong,
                    borderLeftColor: accent,
                    opacity: !isOpen || emitting ? 0.5 : 1,
                  },
                ]}
              >
                <View style={[styles.tileIcon, { backgroundColor: softBg }]}>
                  <Ionicons name={icon} size={26} color={accent} />
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.tileTitleRow}>
                    <Text
                      style={[
                        styles.tileTitle,
                        { color: theme.text, fontSize: scaleFont(19, a11y.fontScale) },
                      ]}
                    >
                      {meta.label}
                    </Text>
                    <View style={[styles.codeBadge, { backgroundColor: softBg }]}>
                      <Text style={{ fontFamily: MONO_FONT, fontWeight: '800', fontSize: 12, color: accent }}>
                        {meta.code}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.tileDesc,
                      { color: theme.textSecondary, fontSize: scaleFont(13, a11y.fontScale) },
                    ]}
                  >
                    {meta.description}
                  </Text>
                </View>

                <Ionicons name="chevron-forward" size={22} color={theme.textMuted} />
              </Pressable>
            );
          })}
        </View>

        {/* Rodapé discreto de privacidade e horário */}
        <View style={[styles.kioskFooter, { borderTopColor: theme.border }]}>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>
            Atendimento anônimo (LGPD) — não é necessário informar CPF ou dados pessoais.
          </Text>
          <Text style={{ fontFamily: MONO_FONT, fontSize: 12, color: theme.textMuted }}>
            07:00 – 17:00
          </Text>
        </View>
      </View>

      <TicketReceiptModal
        ticket={issuedTicket}
        onClose={() => setIssuedTicket(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    maxWidth: 820,
    width: '100%',
    alignSelf: 'center',
  },
  kioskFrame: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  kioskHeader: {
    paddingHorizontal: 22,
    paddingVertical: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  unitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  unitName: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  clock: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: '700',
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  promptBlock: {
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 18,
  },
  promptTitle: {
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  promptSub: {
    fontSize: 14,
    marginTop: 4,
  },
  closedNotice: {
    marginHorizontal: 24,
    marginBottom: 14,
    padding: 12,
    borderRadius: RADII.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionsStack: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    gap: 12,
  },
  optionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderLeftWidth: 5,
  },
  tileIcon: {
    width: 52,
    height: 52,
    borderRadius: RADII.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tileTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  tileTitle: {
    fontWeight: '700',
  },
  codeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.xs,
  },
  tileDesc: {
    marginTop: 4,
    lineHeight: 19,
  },
  kioskFooter: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
});
