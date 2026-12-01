import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { RADII } from '../theme/tokens';

export function ToastHost() {
  const { toasts, dismissToast, theme } = useTickets();
  if (!toasts.length) return null;

  return (
    <View style={styles.container} pointerEvents="box-none">
      {toasts.map((toast) => {
        const accent =
          toast.variant === 'success'
            ? theme.success
            : toast.variant === 'warning'
            ? theme.warningStrong
            : toast.variant === 'error'
            ? theme.danger
            : theme.primary;

        return (
          <View
            key={toast.id}
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              {
                backgroundColor: theme.surface,
                borderColor: theme.borderStrong,
                borderLeftColor: accent,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.text }]}>{toast.title}</Text>
              {!!toast.message && (
                <Text style={[styles.message, { color: theme.textSecondary }]}>
                  {toast.message}
                </Text>
              )}
            </View>
            <Pressable
              onPress={() => dismissToast(toast.id)}
              accessibilityRole="button"
              accessibilityLabel="Fechar aviso"
              hitSlop={8}
            >
              <Ionicons name="close" size={16} color={theme.textMuted} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 18,
    right: 16,
    left: 16,
    alignItems: 'flex-end',
    gap: 8,
    zIndex: 999,
  },
  toast: {
    width: '100%',
    maxWidth: 360,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderLeftWidth: 4,
    shadowColor: '#0C2340',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  title: {
    fontWeight: '700',
    fontSize: 13,
  },
  message: {
    fontSize: 12,
    marginTop: 2,
  },
});
