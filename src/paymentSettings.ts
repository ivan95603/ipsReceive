import AsyncStorage from '@react-native-async-storage/async-storage';

/** Payment fields that are remembered between sessions. */
export type PaymentDefaults = {
  paymentCode: string;
  purpose: string;
  referenceModel: string;
  referenceNumber: string;
};

const STORAGE_KEY = 'ips-qr.last-payment-fields.v1';

const FIELDS: ReadonlyArray<keyof PaymentDefaults> = [
  'paymentCode',
  'purpose',
  'referenceModel',
  'referenceNumber',
];

/** Reads the last used payment fields; missing/invalid values are simply omitted. */
export async function loadPaymentDefaults(): Promise<Partial<PaymentDefaults> | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const source = parsed as Record<string, unknown>;
    const result: Partial<PaymentDefaults> = {};

    for (const field of FIELDS) {
      const value = source[field];
      if (typeof value === 'string') {
        result[field] = value;
      }
    }

    return Object.keys(result).length > 0 ? result : null;
  } catch {
    return null;
  }
}

export async function savePaymentDefaults(defaults: PaymentDefaults): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
  } catch {
    // Best effort: the form keeps working with in-memory state.
  }
}

const AUTO_INCREMENT_KEY = 'ips-qr.reference-auto-increment.v1';

export async function loadReferenceAutoIncrement(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(AUTO_INCREMENT_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function saveReferenceAutoIncrement(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(AUTO_INCREMENT_KEY, enabled ? 'true' : 'false');
  } catch {
    // Best effort.
  }
}
