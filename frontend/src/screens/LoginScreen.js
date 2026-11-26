import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTickets } from '../context/TicketContext';
import { ClinicalCross } from '../components/ClinicalCross';
import { MONO_FONT, RADII, scaleFont } from '../theme/tokens';

export function LoginScreen({ onSuccess }) {
  const { theme, a11y, login } = useTickets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showProfiles, setShowProfiles] = useState(false);

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Informe e-mail institucional e senha.');
      return;
    }
    setLoading(true);
    try {
      const res = await login(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (onSuccess) onSuccess(res.user);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.shell}>
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.borderStrong },
        ]}
      >
        <View style={[styles.cardTop, { borderBottomColor: theme.border }]}>
          <ClinicalCross
            size={32}
            bg={theme.isHighContrast ? '#FFD60A' : theme.primary}
            color={theme.isHighContrast ? '#000000' : '#FFFFFF'}
          />
          <View>
            <Text
              style={[
                styles.title,
                { color: theme.text, fontSize: scaleFont(18, a11y.fontScale) },
              ]}
            >
              Acesso do Colaborador
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Identificação para recepção e coordenação
            </Text>
          </View>
        </View>

        <View style={styles.formBody}>
          {!!error && (
            <View
              accessibilityRole="alert"
              style={[
                styles.errorBox,
                { backgroundColor: theme.dangerBg, borderColor: theme.dangerBorder },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={17} color={theme.danger} />
              <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '600', flex: 1 }}>
                {error}
              </Text>
            </View>
          )}

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.text }]}>E-mail corporativo</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="colaborador@nassautickets.com"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.borderStrong,
                  color: theme.text,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.text }]}>Senha</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Digite sua senha"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              onSubmitEditing={handleSubmit}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.borderStrong,
                  color: theme.text,
                },
              ]}
            />
          </View>

          <Pressable
            disabled={loading}
            onPress={handleSubmit}
            accessibilityRole="button"
            style={[
              styles.submitBtn,
              { backgroundColor: theme.primary, opacity: loading ? 0.65 : 1 },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 14 }}>
                Entrar
              </Text>
            )}
          </Pressable>
        </View>

        {/* Seção discreta e recolhida de credenciais para ambiente de homologação */}
        <View style={[styles.helperFoot, { borderTopColor: theme.border, backgroundColor: theme.surfaceSubtle }]}>
          <Pressable
            onPress={() => setShowProfiles((prev) => !prev)}
            style={styles.helperToggle}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>
              Perfis de homologação (ambiente local)
            </Text>
            <Ionicons
              name={showProfiles ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={theme.textMuted}
            />
          </Pressable>

          {showProfiles && (
            <View style={{ gap: 6, marginTop: 10 }}>
              {[
                { label: 'Atendente — Ana Paula', email: 'ana.silva@nassautickets.com', pass: 'atendente123' },
                { label: 'Coordenação / Gestor — Mariana Costa', email: 'gestor@nassautickets.com', pass: 'gestor123' },
              ].map((item) => (
                <Pressable
                  key={item.email}
                  onPress={() => {
                    setEmail(item.email);
                    setPassword(item.pass);
                    setError('');
                  }}
                  style={[
                    styles.profileRow,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>
                    {item.label}
                  </Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 11, color: theme.textMuted }}>
                    {item.email}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    marginVertical: 24,
  },
  card: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 20,
    borderBottomWidth: 1,
  },
  title: {
    fontWeight: '800',
  },
  formBody: {
    padding: 20,
    gap: 14,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  field: {
    gap: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  submitBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: RADII.sm,
    marginTop: 4,
  },
  helperFoot: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  helperToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileRow: {
    padding: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
});
