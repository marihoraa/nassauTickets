import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTickets } from '../context/TicketContext';
import { TICKET_TYPES } from '../utils/ticketRules';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';

export function PriorityBadge({ type = 'SG', showFull = false }) {
  const { theme, a11y } = useTickets();
  const meta = TICKET_TYPES[type] || TICKET_TYPES.SG;

  const palette =
    type === 'SP'
      ? { bg: theme.spBg, color: theme.sp, border: theme.spBorder }
      : type === 'SE'
      ? { bg: theme.seBg, color: theme.se, border: theme.seBorder }
      : { bg: theme.sgBg, color: theme.sg, border: theme.sgBorder };

  return (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: palette.color }]} />
      <Text
        style={[
          styles.code,
          { color: palette.color, fontSize: scaleFont(11, a11y.fontScale) },
        ]}
      >
        {meta.code}
      </Text>
      <Text
        style={[
          styles.label,
          { color: palette.color, fontSize: scaleFont(12, a11y.fontScale) },
        ]}
      >
        {showFull ? meta.label : meta.shortLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.xs,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 1,
  },
  code: {
    fontFamily: MONO_FONT,
    fontWeight: '800',
  },
  label: {
    fontWeight: '600',
  },
});
