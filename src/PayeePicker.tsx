import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { IpsCode } from './IpsCode';
import type { Translate } from './i18n';
import type { Payee } from './payees';

type PayeePickerProps = {
  visible: boolean;
  payees: Payee[];
  selectedPayeeId: string | null;
  onSelect: (payee: Payee) => void;
  onCreate: (payee: Omit<Payee, 'id'>) => void;
  onClose: () => void;
  t: Translate;
};

const EMPTY_DRAFT = { name: '', address: '', account: '' };

export default function PayeePicker({
  visible,
  payees,
  selectedPayeeId,
  onSelect,
  onCreate,
  onClose,
  t,
}: PayeePickerProps) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setAdding(false);
    setDraft(EMPTY_DRAFT);
    setError(null);
    onClose();
  };

  const normalizedDraftAccount = IpsCode.normalizeAccount(draft.account);

  const submitDraft = () => {
    const name = draft.name.trim();
    if (!name) {
      setError(t('picker.errorName'));
      return;
    }
    if (!/^\d{18}$/.test(normalizedDraftAccount)) {
      setError(t('picker.errorAccount'));
      return;
    }

    onCreate({
      name,
      address: draft.address.trim() || undefined,
      account: normalizedDraftAccount,
    });

    setAdding(false);
    setDraft(EMPTY_DRAFT);
    setError(null);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('picker.closeLabel')}
        />

        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {adding ? t('picker.newTitle') : t('picker.title')}
            </Text>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t('picker.close')}
            >
              <Text style={styles.headerAction}>{t('picker.done')}</Text>
            </Pressable>
          </View>

          {adding ? (
            <View>
              <Text style={styles.label}>{t('picker.name')}</Text>
              <TextInput
                style={styles.input}
                value={draft.name}
                onChangeText={(name) => setDraft((previous) => ({ ...previous, name }))}
                placeholder={t('picker.namePlaceholder')}
                placeholderTextColor="#64748b"
                accessibilityLabel={t('picker.name')}
              />

              <Text style={styles.label}>{t('picker.addressOptional')}</Text>
              <TextInput
                style={styles.input}
                value={draft.address}
                onChangeText={(address) => setDraft((previous) => ({ ...previous, address }))}
                placeholder={t('picker.addressPlaceholder')}
                placeholderTextColor="#64748b"
                accessibilityLabel={t('picker.addressOptional')}
              />

              <Text style={styles.label}>{t('picker.account')}</Text>
              <TextInput
                style={styles.input}
                value={draft.account}
                onChangeText={(account) => setDraft((previous) => ({ ...previous, account }))}
                placeholder={t('picker.accountPlaceholder')}
                placeholderTextColor="#64748b"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={t('picker.account')}
              />
              <Text style={styles.hint}>
                {t('picker.accountHint', { value: normalizedDraftAccount || '…' })}
              </Text>

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <View style={styles.actions}>
                <Pressable
                  onPress={() => {
                    setAdding(false);
                    setDraft(EMPTY_DRAFT);
                    setError(null);
                  }}
                  accessibilityRole="button"
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryLabel}>{t('picker.cancel')}</Text>
                </Pressable>
                <Pressable
                  onPress={submitDraft}
                  accessibilityRole="button"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryLabel}>{t('picker.save')}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View>
              <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                {payees.map((payee) => {
                  const active = payee.id === selectedPayeeId;
                  return (
                    <Pressable
                      key={payee.id}
                      onPress={() => {
                        onSelect(payee);
                        close();
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={t('picker.selectLabel', { name: payee.name })}
                      style={[styles.row, active ? styles.rowActive : null]}
                    >
                      <View style={styles.rowText}>
                        <Text style={styles.rowName}>{payee.name}</Text>
                        {payee.address ? (
                          <Text style={styles.rowAddress}>{payee.address}</Text>
                        ) : null}
                        <Text style={styles.rowAccount}>{payee.account}</Text>
                      </View>
                      {active ? <Text style={styles.check}>✓</Text> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                onPress={() => setAdding(true)}
                accessibilityRole="button"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryLabel}>{t('picker.add')}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    borderRadius: 24,
    backgroundColor: '#ffffff',
    padding: 20,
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerAction: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6366f1',
  },
  list: {
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  rowActive: {
    borderColor: '#6366f1',
    backgroundColor: '#eef2ff',
  },
  rowText: {
    flex: 1,
  },
  rowName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  rowAddress: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748b',
  },
  rowAccount: {
    marginTop: 4,
    fontSize: 11,
    color: '#94a3b8',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  check: {
    fontSize: 16,
    fontWeight: '800',
    color: '#6366f1',
  },
  label: {
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  input: {
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0f172a',
  },
  hint: {
    marginTop: -6,
    marginBottom: 12,
    fontSize: 11,
    color: '#64748b',
  },
  error: {
    marginBottom: 12,
    fontSize: 12,
    color: '#dc2626',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: '#6366f1',
  },
  primaryLabel: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  secondaryLabel: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
});
