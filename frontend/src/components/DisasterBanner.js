import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { RADII } from '../theme/tokens';

export function DisasterBanner({ activeView }) {
  const {
    health,
    simulateOutage,
    pendingStats,
    runHealthCheck,
    toggleSimulatedOutage,
  } = useTickets();

  if (health.healthy) return null;
  const isPublic = activeView === 'panel' || activeView === 'totem';
  const calledCount = pendingStats?.calledCount || 0;
  const emittedCount = pendingStats?.emittedCount || 0;

  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={styles.inner}>
        <View style={styles.left}>
          <Ionicons name="alert-circle" size={18} color="#FEF3C7" />
          <Text style={styles.text}>
            <Text style={{ fontWeight: '800' }}>
              {isPublic ? 'Modo de contingência: ' : 'Banco de dados indisponível: '}
            </Text>
            {isPublic
              ? `exibição em cache seguro. ${
                  calledCount > 0
                    ? `${calledCount} senha(s) chamada(s) na inatividade serão removidas da fila ao reconectar.`
                    : 'Acompanhe a chamada normalmente ou procure a recepção.'
                }`
              : `operações preservadas localmente (${calledCount} chamada(s) para retirar da fila · ${emittedCount} emissão(ões)). Ao retornar, o banco será atualizado automaticamente.`}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable style={styles.btn} onPress={runHealthCheck} accessibilityRole="button">
            <Text style={styles.btnText}>Reconectar e Sincronizar</Text>
          </Pressable>
          {simulateOutage && (
            <Pressable
              style={[styles.btn, { backgroundColor: '#FDE68A' }]}
              onPress={() => toggleSimulatedOutage(false)}
              accessibilityRole="button"
            >
              <Text style={[styles.btnText, { color: '#451A03' }]}>
                Restabelecer Banco
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#7C2D12',
    borderBottomWidth: 1,
    borderBottomColor: '#9A3412',
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  inner: {
    maxWidth: 1360,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 240,
  },
  text: {
    color: '#FFFBEB',
    fontSize: 13,
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  btn: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.xs,
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
});
