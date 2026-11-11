import { StyleSheet, Text, TextInput, View } from 'react-native';

type AmountFieldProps = {
  label: string;
  hint: string;
  placeholder: string;
  value: string;
  onChangeValue: (value: string) => void;
  /** Extra hint, shown in amber, e.g. the note for a zero amount. */
  note?: string;
};

/**
 * Keeps the amount a valid decimal while typing: digits plus at most one
 * separator and at most two decimals (NBS IPS allows "RSD1025,1" / "RSD1025,12").
 * Both "." and "," are accepted as the separator and normalized to ",".
 */
export function sanitizeAmount(raw: string): string {
  const cleaned = raw.replace(/[^\d.,]/g, '');

  const separatorIndex = cleaned.search(/[.,]/);
  if (separatorIndex === -1) {
    const digits = cleaned.replace(/^0+(?=\d)/, '');
    return digits.slice(0, 15);
  }

  const integerPart = cleaned
    .slice(0, separatorIndex)
    .replace(/[.,]/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 15);
  const decimalPart = cleaned
    .slice(separatorIndex + 1)
    .replace(/[.,]/g, '')
    .slice(0, 2);

  if (!integerPart && !decimalPart) {
    return '';
  }

  return `${integerPart || '0'},${decimalPart}`;
}

/**
 * Formats the amount for display once the field loses focus: always exactly two
 * decimals ("1250" → "1250,00", "1250,5" → "1250,50"). An empty value stays empty.
 */
export function formatAmountOnBlur(raw: string): string {
  const sanitized = sanitizeAmount(raw);
  if (!sanitized) {
    return '';
  }

  const [integerPart, decimalPart = ''] = sanitized.split(',');
  return `${integerPart},${decimalPart.padEnd(2, '0').slice(0, 2)}`;
}

export default function AmountField({
  label,
  hint,
  placeholder,
  value,
  onChangeValue,
  note,
}: AmountFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>

      <View style={styles.inputRow}>
        <Text style={styles.currency}>RSD</Text>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={(text) => onChangeValue(sanitizeAmount(text))}
          onFocus={() => {
            // Drop the trailing ",00" while editing so digits can be appended.
            if (value.endsWith(',00')) {
              onChangeValue(value.slice(0, -3) || '0');
            }
          }}
          onBlur={() => onChangeValue(formatAmountOnBlur(value))}
          placeholder={placeholder}
          placeholderTextColor="#64748b"
          keyboardType="decimal-pad"
          inputMode="decimal"
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          maxLength={20}
        />
      </View>

      <Text style={styles.hint}>{hint}</Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    marginBottom: 16,
  },
  label: {
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingLeft: 16,
    paddingRight: 12,
  },
  currency: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#818cf8',
  },
  input: {
    flex: 1,
    paddingHorizontal: 0,
    paddingVertical: 14,
    fontSize: 22,
    fontWeight: '600',
    color: '#f8fafc',
  },
  hint: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: '#94a3b8',
  },
  note: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: '#fbbf24',
  },
});
