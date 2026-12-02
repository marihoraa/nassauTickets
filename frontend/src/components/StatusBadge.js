import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTickets } from '../context/TicketContext';
import { STATE_LABELS } from '../utils/ticketRules';
import { RADII, scaleFont } from '../theme/tokens';

export function StatusBadge({ status, discarded = false }) {
  const { theme, a11y } = useTickets();

  let colors = { bg: theme.surfaceSubtle, color: theme.textSecondary, border: theme.borderStrong };
  if (discarded || status === 'NÃO_COMPARECEU') {
    colors = { bg: theme.dangerBg, color: theme.danger, border: theme.dangerBorder };
  } else if (status === 'ATENDIDA') {
    colors = { bg: theme.successBg, color: theme.success, border: theme.successBorder };
  } else if (status === 'EM_ATENDIMENTO') {
    colors = { bg: theme.primarySoft, color: theme.primary, border: theme.primaryBorder };
  } else if (status === 'CHAMADA_NOVAMENTE') {
    colors = { bg: theme.warningBg, color: theme.warning, border: theme.warningBorder };
  } else if (status === 'CHAMADA') {
    colors = { bg: theme.sgBg, color: theme.navy, border: theme.borderStrong };
  }

  return (
    <View
      style={[
        styles.tag,
        { backgroundColor: colors.bg, borderColor: colors.border },
      ]}
    >
      <Text
        style={[
          styles.text,
          {
            color: theme.isHighContrast && status === 'CHAMADA' ? '#FFFFFF' : colors.color,
            fontSize: scaleFont(11, a11y.fontScale),
          },
        ]}
      >
        {discarded ? 'DESCARTADA' : (STATE_LABELS[status] || status).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.xs,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
