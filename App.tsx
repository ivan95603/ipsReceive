import { useEffect, useMemo, useState } from 'react';
import QRCode from 'react-native-qrcode-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';

import { IpsCode, PAYMENT_CODE_OPTIONS, type IpsCodeInput, type IpsIssue } from './src/IpsCode';
import AmountField from './src/AmountField';
import PayeePicker from './src/PayeePicker';
import {
  LANGUAGES,
  createTranslator,
  detectLanguage,
  loadLanguage,
  paymentCodeLabelKey,
  saveLanguage,
  type Language,
  type TranslationKey,
} from './src/i18n';
import {
  DEFAULT_PAYEES,
  createPayeeId,
  loadPayees,
  loadSelectedPayeeId,
  payeeDisplayName,
  savePayees,
  saveSelectedPayeeId,
  type Payee,
} from './src/payees';
import {
  loadPaymentDefaults,
  loadReferenceAutoIncrement,
  savePaymentDefaults,
  saveReferenceAutoIncrement,
} from './src/paymentSettings';
import { uplatnicaText } from './src/uplatnica';
import { saveUplatnicaPdf } from './src/uplatnicaExport';

/** Every field except the payee's — tag R and N come from the selected payee. */
type PaymentFields = Omit<IpsCodeInput, 'payeeAccount' | 'payeeName'>;

/** A translation key (with optional values) kept in state so it re-renders per language. */
type Message = {
  key: TranslationKey;
  values?: Record<string, string | number>;
};

const issueToMessage = (issue: IpsIssue): Message => ({
  key: `issue.${issue.code}` as TranslationKey,
  values: issue.values,
});

/** Default values used to prefill the payment fields (the amount starts empty). */
const DEFAULT_FIELDS: PaymentFields = {
  amount: '',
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
  const [payees, setPayees] = useState<Payee[]>(DEFAULT_PAYEES);
  const [selectedPayeeId, setSelectedPayeeId] = useState<string | null>(
    DEFAULT_PAYEES[0]?.id ?? null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paymentCodeOpen, setPaymentCodeOpen] = useState(false);

  const [input, setInput] = useState<PaymentFields>(DEFAULT_FIELDS);
  const [payload, setPayload] = useState<string | null>(null);
  const [errors, setErrors] = useState<Message[]>([]);
  const [language, setLanguage] = useState<Language>(detectLanguage);
  const [defaultsReady, setDefaultsReady] = useState(false);
  const [autoIncrement, setAutoIncrement] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  const t = useMemo(() => createTranslator(language), [language]);

  // Keep the browser tab / desktop window title in sync with the chosen language.
  useEffect(() => {
    const doc = (globalThis as { document?: { title?: string } }).document;
    if (doc) {
      doc.title = t('app.title');
    }
  }, [t]);

  const selectedPayee = payees.find((payee) => payee.id === selectedPayeeId) ?? null;

  // An empty amount is generated as zero — the payer's app then asks for the amount.
  const effectiveAmount = input.amount.trim() === '' ? '0' : input.amount;
  const amountTag = IpsCode.formatAmount(effectiveAmount);
  const payloadHasZeroAmount = payload !== null && /\|I:RSD0+(,0+)?\|/.test(payload);

  // Hydrate the stored payees, the last used payee, language and payment fields.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [
        storedPayees,
        storedSelection,
        storedLanguage,
        storedPaymentDefaults,
        storedAutoIncrement,
      ] = await Promise.all([
        loadPayees(),
        loadSelectedPayeeId(),
        loadLanguage(),
        loadPaymentDefaults(),
        loadReferenceAutoIncrement(),
      ]);
      if (cancelled) {
        return;
      }

      const list = storedPayees.length > 0 ? storedPayees : DEFAULT_PAYEES;
      if (storedPayees.length === 0) {
        void savePayees(DEFAULT_PAYEES);
      }

      setPayees(list);
      const remembered = list.some((payee) => payee.id === storedSelection)
        ? storedSelection
        : list[0]?.id ?? null;
      setSelectedPayeeId(remembered);

      if (storedLanguage) {
        setLanguage(storedLanguage);
      }

      if (storedPaymentDefaults) {
        setInput((previous) => ({ ...previous, ...storedPaymentDefaults }));
      }

      setAutoIncrement(storedAutoIncrement);
      setDefaultsReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Remember the payment fields shortly after they change.
  useEffect(() => {
    if (!defaultsReady) {
      return;
    }

    const timer = setTimeout(() => {
      void savePaymentDefaults({
        paymentCode: input.paymentCode,
        purpose: input.purpose ?? '',
        referenceModel: input.referenceModel ?? '',
        referenceNumber: input.referenceNumber ?? '',
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [
    defaultsReady,
    input.paymentCode,
    input.purpose,
    input.referenceModel,
    input.referenceNumber,
  ]);

  const changeLanguage = (next: Language) => {
    setLanguage(next);
    void saveLanguage(next);
  };

  const update = (patch: Partial<PaymentFields>) =>
    setInput((previous) => ({ ...previous, ...patch }));

  const rememberSelection = (payee: Payee) => {
    setSelectedPayeeId(payee.id);
    void saveSelectedPayeeId(payee.id);
  };

  const selectPayee = (payee: Payee) => {
    rememberSelection(payee);
    setPickerOpen(false);
  };

  const deletePayee = (payee: Payee) => {
    const next = payees.filter((item) => item.id !== payee.id);

    setPayees(next);
    void savePayees(next);

    // Removing the selected payee falls back to the first remaining one.
    if (payee.id === selectedPayeeId) {
      const fallbackId = next[0]?.id ?? null;
      setSelectedPayeeId(fallbackId);
      void saveSelectedPayeeId(fallbackId);
      setPayload(null);
    }
  };

  const createPayee = (draft: Omit<Payee, 'id'>) => {
    const payee: Payee = { ...draft, id: createPayeeId() };
    const next = [...payees, payee];

    setPayees(next);
    void savePayees(next);
    rememberSelection(payee);
  };

  const generate = () => {
    if (!selectedPayee) {
      setErrors([{ key: 'error.noPayee' }]);
      setPayload(null);
      return;
    }

    const result = IpsCode.tryCreate({
      ...input,
      amount: effectiveAmount,
      payeeAccount: selectedPayee.account,
      payeeName: payeeDisplayName(selectedPayee),
    });

    setErrors(result.issues.map(issueToMessage));
    setPayload(result.code ? result.code.payload : null);
    setPdfFailed(false);

    if (result.code && autoIncrement) {
      update({ referenceNumber: IpsCode.incrementReference(input.referenceNumber ?? '') });
    }
  };

  const clear = () => {
    setPayload(null);
    setErrors([]);
    setPdfFailed(false);
  };

  const downloadUplatnica = async () => {
    if (!payload) {
      return;
    }

    setPdfBusy(true);
    setPdfFailed(false);

    try {
      await saveUplatnicaPdf(payload, uplatnicaText(t));
    } catch {
      setPdfFailed(true);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <LinearGradient colors={['#0f172a', '#1e1b4b', '#312e81']} style={styles.screen}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.languageRow}>
            {LANGUAGES.map((option) => {
              const active = option.id === language;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => changeLanguage(option.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={option.label}
                  style={[styles.languageChip, active ? styles.languageChipActive : null]}
                >
                  <Text
                    style={[styles.languageLabel, active ? styles.languageLabelActive : null]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.title}>{t('app.title')}</Text>
          <Text style={styles.subtitle}>{t('app.subtitle')}</Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('payee.section')}</Text>

            <Pressable
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('payee.chooseLabel')}
              style={({ pressed }) => [styles.select, pressed ? styles.selectPressed : null]}
            >
              <View style={styles.selectText}>
                <Text style={styles.selectValue} numberOfLines={1}>
                  {selectedPayee ? selectedPayee.name : t('payee.select')}
                </Text>
                {selectedPayee?.address ? (
                  <Text style={styles.selectMeta} numberOfLines={1}>
                    {selectedPayee.address}
                  </Text>
                ) : null}
                <Text style={styles.selectAccount} numberOfLines={1}>
                  {selectedPayee ? selectedPayee.account : t('payee.none')}
                </Text>
              </View>
              <Text style={styles.selectChevron}>▾</Text>
            </Pressable>

            <Text style={styles.hint}>
              {selectedPayee ? t('payee.hint') : t('payee.hintEmpty')}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('payment.section')}</Text>

            <AmountField
              label={t('payment.amount')}
              value={input.amount}
              onChangeValue={(amount) => update({ amount })}
              placeholder={t('payment.amountPlaceholder')}
              hint={t('payment.amountHint', { value: amountTag || '…' })}
              note={t('payment.zeroAmountNote')}
            />

            <Text style={styles.label}>{t('payment.code')}</Text>
            <Pressable
              onPress={() => setPaymentCodeOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: paymentCodeOpen }}
              accessibilityLabel={`${t('payment.code')}: ${input.paymentCode} ${t(
                paymentCodeLabelKey(input.paymentCode),
              )}`}
              style={({ pressed }) => [
                styles.select,
                pressed ? styles.selectPressed : null,
                paymentCodeOpen ? styles.selectOpen : null,
              ]}
            >
              <Text style={styles.selectValue} numberOfLines={1}>
                {input.paymentCode} · {t(paymentCodeLabelKey(input.paymentCode))}
              </Text>
              <Text style={[styles.selectChevron, paymentCodeOpen ? styles.selectChevronOpen : null]}>
                ▾
              </Text>
            </Pressable>

            {paymentCodeOpen ? (
              <View style={styles.dropdown}>
                {PAYMENT_CODE_OPTIONS.map((option) => {
                  const active = input.paymentCode === option.code;
                  const label = t(paymentCodeLabelKey(option.code));
                  return (
                    <Pressable
                      key={option.code}
                      onPress={() => {
                        update({ paymentCode: option.code });
                        setPaymentCodeOpen(false);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`${option.code} ${label}`}
                      style={({ pressed }) => [
                        styles.dropdownItem,
                        active ? styles.dropdownItemActive : null,
                        pressed ? styles.dropdownItemPressed : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dropdownItemCode,
                          active ? styles.dropdownItemCodeActive : null,
                        ]}
                      >
                        {option.code}
                      </Text>
                      <Text
                        style={[
                          styles.dropdownItemLabel,
                          active ? styles.dropdownItemLabelActive : null,
                        ]}
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                      {active ? <Text style={styles.dropdownItemCheck}>✓</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Field
              label={t('payment.purpose')}
              value={input.purpose ?? ''}
              onChangeText={(purpose) => update({ purpose })}
              placeholder={t('payment.purposePlaceholder')}
              maxLength={35}
              hint={t('payment.purposeHint')}
            />

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <Field
                  label={t('payment.model')}
                  value={input.referenceModel ?? ''}
                  onChangeText={(referenceModel) => update({ referenceModel })}
                  placeholder={t('payment.modelPlaceholder')}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.rowItemWide}>
                <Field
                  label={t('payment.reference')}
                  value={input.referenceNumber ?? ''}
                  onChangeText={(referenceNumber) => update({ referenceNumber })}
                  placeholder={t('payment.referencePlaceholder')}
                  maxLength={23}
                />
              </View>
            </View>

            <Pressable
              onPress={() => {
                const enabled = !autoIncrement;
                setAutoIncrement(enabled);
                void saveReferenceAutoIncrement(enabled);
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoIncrement }}
              accessibilityLabel={t('payment.autoIncrement')}
              style={[styles.toggle, autoIncrement ? styles.toggleActive : null]}
            >
              <View style={[styles.toggleBox, autoIncrement ? styles.toggleBoxActive : null]}>
                {autoIncrement ? <Text style={styles.toggleCheck}>✓</Text> : null}
              </View>
              <Text style={[styles.toggleLabel, autoIncrement ? styles.toggleLabelActive : null]}>
                {t('payment.autoIncrement')}
              </Text>
            </Pressable>

            {autoIncrement ? (
              <Text style={styles.hint}>
                {t('payment.autoIncrementHint', {
                  value: IpsCode.incrementReference(input.referenceNumber ?? '') || '…',
                })}
              </Text>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('payer.section')}</Text>

            <Field
              label={t('payer.name')}
              value={input.payerName ?? ''}
              onChangeText={(payerName) => update({ payerName })}
              placeholder={t('payer.namePlaceholder')}
            />

            <Field
              label={t('payer.address')}
              value={input.payerAddress ?? ''}
              onChangeText={(payerAddress) => update({ payerAddress })}
              placeholder={t('payer.addressPlaceholder')}
            />
          </View>

          <Pressable
            onPress={generate}
            accessibilityRole="button"
            accessibilityLabel={t('action.generate')}
            style={({ pressed }) => [styles.buttonWrap, pressed ? styles.pressed : null]}
          >
            <LinearGradient
              colors={['#6366f1', '#a855f7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              <Text style={styles.buttonLabel}>{t('action.generate')}</Text>
            </LinearGradient>
          </Pressable>

          {errors.length > 0 ? (
            <View style={styles.errorBox}>
              {errors.map((error) => (
                <Text key={error.key} style={styles.errorText}>
                  • {t(error.key, error.values)}
                </Text>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={payload !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={clear}
      >
        <ScrollView
          style={styles.overlay}
          contentContainerStyle={styles.overlayContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Tapping the backdrop closes the overlay. */}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={clear}
            accessibilityRole="button"
            accessibilityLabel={t('qr.closeLabel')}
          />

          <View style={styles.overlayCard}>
            <Text style={styles.overlayTitle}>{t('qr.title')}</Text>
            <Text style={styles.overlaySubtitle}>{t('qr.subtitle')}</Text>

            {payloadHasZeroAmount ? (
              <Text style={styles.overlayNote}>{t('payment.zeroAmountNote')}</Text>
            ) : null}

            {payload ? (
              <View style={styles.overlayQrFrame}>
                <QRCode value={payload} size={240} color="#0f172a" backgroundColor="#ffffff" />
              </View>
            ) : null}

            <ScrollView
              style={styles.overlayPayloadScroll}
              contentContainerStyle={styles.overlayPayloadContent}
            >
              <Text selectable style={styles.overlayPayload}>
                {payload}
              </Text>
            </ScrollView>

            <Text style={styles.overlayHint}>{t('pdf.hint')}</Text>

            <Pressable
              onPress={downloadUplatnica}
              disabled={pdfBusy}
              accessibilityRole="button"
              accessibilityLabel={t('pdf.button')}
              accessibilityState={{ disabled: pdfBusy, busy: pdfBusy }}
              style={({ pressed }) => [styles.overlayPdf, pressed ? styles.pressed : null]}
            >
              <LinearGradient
                colors={['#6366f1', '#a855f7']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.overlayPdfInner}
              >
                <Text style={styles.overlayPdfLabel}>
                  {pdfBusy ? t('pdf.preparing') : t('pdf.button')}
                </Text>
              </LinearGradient>
            </Pressable>

            {pdfFailed ? <Text style={styles.overlayError}>{t('pdf.error')}</Text> : null}

            <Pressable
              onPress={clear}
              accessibilityRole="button"
              accessibilityLabel={t('qr.closeLabel')}
              style={({ pressed }) => [styles.overlayClose, pressed ? styles.pressed : null]}
            >
              <Text style={styles.overlayCloseLabel}>{t('qr.close')}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </Modal>

      <PayeePicker
        visible={pickerOpen}
        payees={payees}
        selectedPayeeId={selectedPayeeId}
        onSelect={selectPayee}
        onCreate={createPayee}
        onDelete={deletePayee}
        onClose={() => setPickerOpen(false)}
        t={t}
      />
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
  languageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 20,
  },
  languageChip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  languageChipActive: {
    backgroundColor: '#6366f1',
    borderColor: '#818cf8',
  },
  languageLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  languageLabelActive: {
    color: '#ffffff',
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 26,
    fontSize: 15,
    lineHeight: 22,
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
    marginBottom: 14,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#a5b4fc',
  },
  field: {
    marginBottom: 16,
  },
  label: {
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  input: {
    minHeight: 54,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#f8fafc',
  },
  inputMultiline: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  hint: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: '#94a3b8',
  },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
  },
  selectPressed: {
    borderColor: '#818cf8',
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
  },
  selectText: {
    flex: 1,
  },
  selectValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#f8fafc',
  },
  selectMeta: {
    marginTop: 4,
    fontSize: 13,
    color: '#94a3b8',
  },
  selectAccount: {
    marginTop: 5,
    fontSize: 12,
    color: '#818cf8',
    letterSpacing: 0.4,
  },
  selectChevron: {
    fontSize: 20,
    color: '#a5b4fc',
  },
  selectChevronOpen: {
    transform: [{ rotate: '180deg' }],
  },
  selectOpen: {
    borderColor: '#818cf8',
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
  },
  dropdown: {
    marginTop: 8,
    marginBottom: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(2, 6, 23, 0.92)',
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  dropdownItemActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.22)',
  },
  dropdownItemPressed: {
    backgroundColor: 'rgba(99, 102, 241, 0.32)',
  },
  dropdownItemCode: {
    width: 44,
    fontSize: 16,
    fontWeight: '800',
    color: '#a5b4fc',
    fontVariant: ['tabular-nums'],
  },
  dropdownItemCodeActive: {
    color: '#e0e7ff',
  },
  dropdownItemLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#cbd5e1',
  },
  dropdownItemLabelActive: {
    color: '#ffffff',
  },
  dropdownItemCheck: {
    fontSize: 16,
    fontWeight: '800',
    color: '#818cf8',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  toggleActive: {
    borderColor: '#818cf8',
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
  },
  toggleBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBoxActive: {
    borderColor: '#818cf8',
    backgroundColor: '#6366f1',
  },
  toggleCheck: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  toggleLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#cbd5e1',
  },
  toggleLabelActive: {
    color: '#e0e7ff',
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
    minHeight: 58,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  buttonLabel: {
    color: '#ffffff',
    fontSize: 17,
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
    fontSize: 14,
    lineHeight: 20,
    color: '#fecaca',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
  },
  overlayContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    backgroundColor: '#ffffff',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 22,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.4,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 16 },
      },
      android: { elevation: 16 },
      default: { boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)' },
    }),
  },
  overlayTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0f172a',
  },
  overlaySubtitle: {
    marginTop: 4,
    marginBottom: 18,
    fontSize: 14,
    color: '#64748b',
  },
  overlayNote: {
    marginTop: -8,
    marginBottom: 14,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    fontWeight: '600',
    color: '#b45309',
  },
  overlayQrFrame: {
    padding: 8,
    borderRadius: 18,
    backgroundColor: '#ffffff',
  },
  overlayPayloadScroll: {
    alignSelf: 'stretch',
    maxHeight: 80,
    marginTop: 16,
  },
  overlayPayloadContent: {
    paddingHorizontal: 2,
  },
  overlayPayload: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    color: '#475569',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  overlayHint: {
    alignSelf: 'stretch',
    marginTop: 14,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    color: '#64748b',
  },
  overlayPdf: {
    alignSelf: 'stretch',
    marginTop: 12,
    borderRadius: 999,
    overflow: 'hidden',
  },
  overlayPdfInner: {
    minHeight: 54,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  overlayPdfLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  overlayError: {
    alignSelf: 'stretch',
    marginTop: 10,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
    color: '#b91c1c',
  },
  overlayClose: {
    alignSelf: 'stretch',
    marginTop: 12,
    minHeight: 52,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.6)',
  },
  overlayCloseLabel: {
    color: '#475569',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
