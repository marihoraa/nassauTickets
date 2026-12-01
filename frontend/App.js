import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { TicketProvider, useTickets } from './src/context/TicketContext';
import { Navbar } from './src/components/Navbar';
import { DisasterBanner } from './src/components/DisasterBanner';
import { ToastHost } from './src/components/ToastHost';
import { PanelScreen } from './src/screens/PanelScreen';
import { TotemScreen } from './src/screens/TotemScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { AttendantScreen } from './src/screens/AttendantScreen';
import { ManagerScreen } from './src/screens/ManagerScreen';
import { RADII } from './src/theme/tokens';

function AppShell() {
  const { theme, currentUser } = useTickets();
  const [activeView, setActiveView] = useState('panel');
  const [kioskMode, setKioskMode] = useState(false);

  const handleNavigate = (view) => {
    setActiveView(view);
    if (view !== 'panel' && view !== 'totem') {
      setKioskMode(false);
    }
  };

  const renderScreen = () => {
    if (activeView === 'panel') {
      return (
        <PanelScreen
          kioskMode={kioskMode}
          onToggleKiosk={() => setKioskMode((prev) => !prev)}
          onOpenLogin={() => handleNavigate('attendant')}
        />
      );
    }

    if (activeView === 'totem') {
      return (
        <TotemScreen
          kioskMode={kioskMode}
          onToggleKiosk={() => setKioskMode((prev) => !prev)}
        />
      );
    }

    if (activeView === 'attendant') {
      if (!currentUser) {
        return <LoginScreen onSuccess={() => setActiveView('attendant')} />;
      }
      return <AttendantScreen onOpenManager={() => setActiveView('manager')} />;
    }

    if (activeView === 'manager') {
      if (!currentUser) {
        return (
          <LoginScreen
            onSuccess={(u) =>
              setActiveView(u.role === 'GESTOR' ? 'manager' : 'attendant')
            }
          />
        );
      }
      if (currentUser.role !== 'GESTOR') {
        return (
          <View
            style={[
              styles.blockedCard,
              { backgroundColor: theme.surface, borderColor: theme.borderStrong },
            ]}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: theme.text }}>
              Acesso restrito à Coordenação
            </Text>
            <Text style={{ color: theme.textSecondary, textAlign: 'center', marginVertical: 10, fontSize: 13 }}>
              Apenas o usuário com perfil de Gestor possui permissão para relatórios e cadastros.
            </Text>
            <Pressable
              onPress={() => setActiveView('attendant')}
              style={{
                backgroundColor: theme.primary,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: RADII.sm,
              }}
            >
              <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 13 }}>
                Voltar ao Posto de Atendimento
              </Text>
            </Pressable>
          </View>
        );
      }
      return <ManagerScreen />;
    }

    return null;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.navy }]} edges={['top']}>
      <StatusBar style={theme.isHighContrast ? 'light' : 'dark'} />
      <View style={[styles.container, { backgroundColor: theme.bg }]}>
        <Navbar
          activeView={activeView}
          onNavigate={handleNavigate}
          kioskMode={kioskMode}
        />

        <DisasterBanner activeView={activeView} />

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            kioskMode && styles.scrollContentKiosk,
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.innerMax, kioskMode && { maxWidth: '100%' }]}>
            {renderScreen()}
          </View>

          {!kioskMode && (
            <View style={[styles.footer, { borderTopColor: theme.border }]}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                Laboratório de Análises Clínicas · Gestão de Atendimento · Expediente 07:00 às 17:00
              </Text>
            </View>
          )}
        </ScrollView>

        <ToastHost />
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <TicketProvider>
        <AppShell />
      </TicketProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
    justifyContent: 'space-between',
  },
  scrollContentKiosk: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 10,
  },
  innerMax: {
    width: '100%',
    maxWidth: 1360,
    alignSelf: 'center',
  },
  footer: {
    marginTop: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  blockedCard: {
    maxWidth: 440,
    alignSelf: 'center',
    padding: 24,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 24,
  },
});
