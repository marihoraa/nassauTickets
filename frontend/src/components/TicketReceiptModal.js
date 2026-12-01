import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { ClinicalCross } from './ClinicalCross';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';
import { TICKET_TYPES } from '../utils/ticketRules';
import { formatDateTime } from '../utils/formatters';

export function TicketReceiptModal({ ticket, onClose }) {
  const { theme, a11y } = useTickets();
  const [countdown, setCountdown] = useState(12);

  useEffect(() => {
    if (!ticket) return undefined;
    setCountdown(12);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [ticket, onClose]);

  if (!ticket) return null;
  const meta = TICKET_TYPES[ticket.type];

  const handlePrintOrShare = async () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.print();
      return;
    }
    await Share.share({
      title: `Senha ${ticket.code}`,
      message: `Laboratório de Análises Clínicas — Comprovante\nSenha: ${ticket.code}\nCategoria: ${meta.label}\nEmissão: ${formatDateTime(ticket.issuedAt)}`,
    });
  };

  return (
    <Modal visible={Boolean(ticket)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.slip,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={styles.slipHeader}>
            <ClinicalCross
              size={24}
              bg={theme.isHighContrast ? '#FFD60A' : theme.primary}
              color={theme.isHighContrast ? '#000000' : '#FFFFFF'}
            />
            <View>
              <Text style={[styles.labTitle, { color: theme.text }]}>
                LABORATÓRIO DE ANÁLISES CLÍNICAS
              </Text>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                Comprovante de Senha · Recepção
              </Text>
            </View>
          </View>

          <View style={[styles.tearLine, { borderBottomColor: theme.borderStrong }]} />

          <View style={styles.centerBlock}>
            <Text style={[styles.microLabel, { color: theme.textMuted }]}>
              {meta.label.toUpperCase()}
            </Text>
            <Text
              style={[
                styles.ticketCode,
                {
                  color: theme.isHighContrast ? '#FFD60A' : theme.navy,
                  fontSize: scaleFont(32, a11y.fontScale),
                },
              ]}
            >
              {ticket.code}
            </Text>
            <Text style={{ fontSize: 13, color: theme.textSecondary, textAlign: 'center' }}>
              Aguarde a chamada no painel da sala de espera.
            </Text>
          </View>

          <View style={[styles.tearLine, { borderBottomColor: theme.borderStrong }]} />

          <View style={styles.metaGrid}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.metaKey, { color: theme.textMuted }]}>DATA E HORA</Text>
              <Text style={[styles.metaVal, { color: theme.text }]}>
                {formatDateTime(ticket.issuedAt)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.metaKey, { color: theme.textMuted }]}>CATEGORIA</Text>
              <Text style={[styles.metaVal, { color: theme.text }]}>{meta.code}</Text>
            </View>
          </View>

          <Text style={[styles.countdownNote, { color: theme.textMuted }]}>
            Retorno automático à tela inicial em {countdown}s
          </Text>

          <View style={styles.actions}>
            <Pressable
              onPress={handlePrintOrShare}
              accessibilityRole="button"
              style={[
                styles.btn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.borderStrong,
                  borderWidth: 1,
                },
              ]}
            >
              <Ionicons
                name={Platform.OS === 'web' ? 'print-outline' : 'share-outline'}
                size={16}
                color={theme.text}
              />
              <Text style={{ fontWeight: '700', fontSize: 13, color: theme.text }}>
                {Platform.OS === 'web' ? 'Imprimir' : 'Compartilhar'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={[styles.btn, { backgroundColor: theme.primary }]}
            >
              <Text style={{ fontWeight: '700', fontSize: 13, color: theme.onPrimary }}>
                Concluir
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 35, 64, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  slip: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 22,
  },
  slipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  labTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tearLine: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    marginVertical: 16,
  },
  centerBlock: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  microLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  ticketCode: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginVertical: 10,
  },
  metaGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaKey: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  metaVal: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  countdownNote: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADII.sm,
  },
});
