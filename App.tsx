import { useState } from 'react';
import QRCode from 'react-native-qrcode-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';

import { IpsCode, PAYMENT_CODE_OPTIONS, type IpsCodeInput } from './src/IpsCode';

/** Default (hardcoded) values used to prefill the form. */
const DEFAULT_INPUT: IpsCodeInput = {
  payeeAccount: '840-955845-10',
  payeeName: 'Čigra doo Leskovac\nBulevar oslobođenja 12, Leskovac',
  amount: '1025,12',
  paymentCode: '221',
  purpose: 'Plaćanje po računu',
  referenceModel: '97',
  referenceNumber: '14123412',
  payerName: '',
  payerAddress: '',
};

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  hint?: string;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  maxLength?: number;
};

function Field({ label, value, onChangeText, hint, placeholder, keyboardType, multiline, maxLength }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline ? styles.inputMultiline : null]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#64748b"
        keyboardType={keyboardType}
        accessibilityLabel={label}
        multiline={multiline}
        maxLength={maxLength}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export default function App() {
  const [input, setInput] = useState<IpsCodeInput>(DEFAULT_INPUT);
  const [payload, setPayload] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const update = (patch: Partial<IpsCodeInput>) =>
    setInput((previous) => ({ ...previous, ...patch }));

  const generate = () => {
    const result = IpsCode.tryCreate(input);
    setErrors(result.errors);
    setPayload(result.code ? result.code.payload : null);
  };

  const clear = () => {
    setPayload(null);
    setErrors([]);
  };

  return (
    <LinearGradient colors={['#0f172a', '#1e1b4b', '#312e81']} style={styles.screen}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>IPS QR Generator</Text>
          <Text style={styles.subtitle}>
            Choose the value of every NBS IPS QR tag, then generate the code.
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Payee</Text>

            <Field
              label="Account number · R"
              value={input.payeeAccount}
              onChangeText={(payeeAccount) => update({ payeeAccount })}
              placeholder="840-955845-10"
              hint={`18 digits → ${IpsCode.normalizeAccount(input.payeeAccount) || '…'}`}
            />

            <Field
              label="Name and address · N"
              value={input.payeeName}
              onChangeText={(payeeName) => update({ payeeName })}
              placeholder={'Čigra doo Leskovac\nBulevar oslobođenja 12, Leskovac'}
              multiline
              maxLength={70}
              hint={`${input.payeeName.length}/70 characters · up to 3 lines`}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Payment</Text>

            <Field
              label="Amount · I"
              value={input.amount}
              onChangeText={(amount) => update({ amount })}
              placeholder="1025,12"
              keyboardType="decimal-pad"
              hint={`Tag content → ${IpsCode.formatAmount(input.amount) || '…'}`}
            />

            <Text style={styles.label}>Payment code · SF</Text>
            <View style={styles.chips}>
              {PAYMENT_CODE_OPTIONS.map((option) => {
                const active = input.paymentCode === option.code;
                return (
                  <Pressable
                    key={option.code}
                    onPress={() => update({ paymentCode: option.code })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${option.code} ${option.label}`}
                    style={[styles.chip, active ? styles.chipActive : null]}
                  >
                    <Text style={[styles.chipLabel, active ? styles.chipLabelActive : null]}>
                      {option.code} · {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Field
              label="Purpose · S (optional)"
              value={input.purpose ?? ''}
              onChangeText={(purpose) => update({ purpose })}
              placeholder="Plaćanje po računu"
              maxLength={35}
              hint="Max 35 characters, single line"
            />

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <Field
                  label="Model · RO"
                  value={input.referenceModel ?? ''}
                  onChangeText={(referenceModel) => update({ referenceModel })}
                  placeholder="97"
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.rowItemWide}>
                <Field
                  label="Reference number · RO"
                  value={input.referenceNumber ?? ''}
                  onChangeText={(referenceNumber) => update({ referenceNumber })}
                  placeholder="14123412"
                  maxLength={23}
                />
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Payer · P (optional)</Text>

            <Field
              label="Name"
              value={input.payerName ?? ''}
              onChangeText={(payerName) => update({ payerName })}
              placeholder="Petar Petrović"
            />

            <Field
              label="Address"
              value={input.payerAddress ?? ''}
              onChangeText={(payerAddress) => update({ payerAddress })}
              placeholder="Nemanjina 4, Beograd"
            />
          </View>

          <Pressable
            onPress={generate}
            accessibilityRole="button"
            accessibilityLabel="Generate QR code"
            style={({ pressed }) => [styles.buttonWrap, pressed ? styles.pressed : null]}
          >
            <LinearGradient
              colors={['#6366f1', '#a855f7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              <Text style={styles.buttonLabel}>Generate QR Code</Text>
            </LinearGradient>
          </Pressable>

          {errors.length > 0 ? (
            <View style={styles.errorBox}>
              {errors.map((error) => (
                <Text key={error} style={styles.errorText}>
                  • {error}
                </Text>
              ))}
            </View>
          ) : null}

          {payload ? (
            <View style={styles.resultCard}>
              <QRCode value={payload} size={236} color="#0f172a" backgroundColor="#ffffff" />
              <Text style={styles.resultLabel}>Encoded string</Text>
              <Text selectable style={styles.resultValue}>
                {payload}
              </Text>
              <Pressable onPress={clear} accessibilityRole="button" style={styles.clearButton}>
                <Text style={styles.clearLabel}>Clear</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  fill: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 48,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#f8fafc',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 24,
    fontSize: 14,
    lineHeight: 20,
    color: '#c7d2fe',
    textAlign: 'center',
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: {
    marginBottom: 12,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#a5b4fc',
  },
  field: {
    marginBottom: 14,
  },
  label: {
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#f8fafc',
  },
  inputMultiline: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  hint: {
    marginTop: 6,
    fontSize: 11,
    color: '#94a3b8',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.4)',
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
  },
  chipActive: {
    backgroundColor: '#6366f1',
    borderColor: '#818cf8',
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#cbd5e1',
  },
  chipLabelActive: {
    color: '#ffffff',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  rowItem: {
    flex: 1,
  },
  rowItemWide: {
    flex: 2,
  },
  buttonWrap: {
    marginTop: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  button: {
    paddingVertical: 17,
    alignItems: 'center',
    borderRadius: 999,
  },
  buttonLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  errorBox: {
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.45)',
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    padding: 14,
    gap: 6,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#fecaca',
  },
  resultCard: {
    marginTop: 24,
    borderRadius: 24,
    backgroundColor: '#ffffff',
    padding: 20,
    alignItems: 'center',
  },
  resultLabel: {
    marginTop: 18,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#94a3b8',
  },
  resultValue: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    color: '#0f172a',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  clearButton: {
    marginTop: 16,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  clearLabel: {
    color: '#6366f1',
    fontSize: 14,
    fontWeight: '700',
  },
});
