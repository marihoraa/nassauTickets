import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { ClinicalCross } from './ClinicalCross';
import { formatShortTime } from '../utils/formatters';
import { MONO_FONT, RADII } from '../theme/tokens';

export function Navbar({ activeView, onNavigate, kioskMode }) {
  const {
    theme,
    now,
    isOpen,
    health,
    currentUser,
    logout,
    a11y,
    toggleHighContrast,
    adjustFontScale,
  } = useTickets();
  const { width } = useWindowDimensions();
  const isCompact = width < 860;

  if (kioskMode) return null;

  const navItems = [
    { id: 'panel', label: 'Painel TV' },
    { id: 'totem', label: 'Totem' },
    { id: 'attendant', label: 'Atendimento' },
  ];
  if (currentUser?.role === 'GESTOR') {
    navItems.push({ id: 'manager', label: 'Gestão' });
  }

  const statusColor = !health.healthy
    ? theme.warningStrong
    : !isOpen
    ? theme.danger
    : theme.success;

  const statusLabel = !health.healthy
    ? 'Contingência'
    : isOpen
    ? 'Expediente ativo'
    : 'Encerrado';

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: theme.surface,
          borderBottomColor: theme.border,
          borderTopColor: theme.navy,
        },
      ]}
    >
      <View style={styles.inner}>
        <View style={styles.mainRow}>
          <Pressable
            onPress={() => onNavigate('panel')}
            accessibilityRole="button"
            accessibilityLabel="NassauTickets Laboratório de Análises Clínicas"
            style={styles.brand}
          >
            <ClinicalCross
              size={30}
              bg={theme.isHighContrast ? '#FFD60A' : theme.primary}
              color={theme.isHighContrast ? '#000000' : '#FFFFFF'}
            />
            <View>
              <Text style={[styles.brandName, { color: theme.text }]}>NassauTickets</Text>
              <Text style={[styles.brandUnit, { color: theme.textMuted }]}>
                Laboratório de Análises Clínicas
              </Text>
            </View>
          </Pressable>

          {!isCompact && (
            <View style={styles.desktopTabs} accessibilityRole="tablist">
              {navItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => onNavigate(item.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.tabItem,
                      {
                        borderBottomColor: active ? theme.primary : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        {
                          color: active ? theme.text : theme.textSecondary,
                          fontWeight: active ? '700' : '500',
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={styles.rightControls}>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
              ]}
            >
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 12,
                  fontWeight: '700',
                  color: theme.text,
                }}
              >
                {formatShortTime(now.toISOString())}
              </Text>
              {!isCompact && (
                <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                  · {statusLabel}
                </Text>
              )}
            </View>

            <View
              style={[
                styles.a11yBar,
                { borderColor: theme.border, backgroundColor: theme.surfaceSubtle },
              ]}
            >
              <Pressable
                onPress={() => adjustFontScale(-0.08)}
                accessibilityLabel="Diminuir fonte"
                style={styles.a11yCell}
              >
                <Text style={[styles.a11yText, { color: theme.text }]}>A-</Text>
              </Pressable>
              <View style={[styles.dividerV, { backgroundColor: theme.border }]} />
              <Pressable
                onPress={() => adjustFontScale(0.08)}
                accessibilityLabel="Aumentar fonte"
                style={styles.a11yCell}
              >
                <Text style={[styles.a11yText, { color: theme.text }]}>A+</Text>
              </Pressable>
              <View style={[styles.dividerV, { backgroundColor: theme.border }]} />
              <Pressable
                onPress={toggleHighContrast}
                accessibilityLabel="Alternar alto contraste"
                style={[
                  styles.a11yCell,
                  a11y.highContrast && { backgroundColor: theme.primary },
                ]}
              >
                <Ionicons
                  name="contrast-outline"
                  size={14}
                  color={a11y.highContrast ? theme.onPrimary : theme.text}
                />
              </Pressable>
            </View>

            {currentUser && (
              <Pressable
                onPress={logout}
                accessibilityRole="button"
                accessibilityLabel={`Encerrar sessão de ${currentUser.name}`}
                style={[
                  styles.logoutBtn,
                  { borderColor: theme.border, backgroundColor: theme.surface },
                ]}
              >
                <Ionicons name="log-out-outline" size={15} color={theme.textSecondary} />
                {!isCompact && (
                  <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                    Sair
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        </View>

        {isCompact && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.mobileTabs,
              { borderTopColor: theme.border },
            ]}
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onNavigate(item.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.mobileTabItem,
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
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderTopWidth: 3,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
  },
  inner: {
    maxWidth: 1360,
    width: '100%',
    alignSelf: 'center',
  },
  mainRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  brandUnit: {
    fontSize: 11,
    fontWeight: '500',
  },
  desktopTabs: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 58,
    gap: 4,
  },
  tabItem: {
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 2.5,
  },
  tabText: {
    fontSize: 14,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  a11yBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.sm,
    overflow: 'hidden',
  },
  a11yCell: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  a11yText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dividerV: {
    width: 1,
    height: 16,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  mobileTabs: {
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 2,
  },
  mobileTabItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 2.5,
  },
});
