import AsyncStorage from '@react-native-async-storage/async-storage';

/** A payee the user has created. Tag R and tag N are filled from these values. */
export type Payee = {
  id: string;
  /** Tag N — payee name / business name. */
  name: string;
  /** Tag N — optional second line with the address. */
  address?: string;
  /** Tag R — payee account, always kept as 18 digits. */
  account: string;
};

/** Seeded on first launch so the picker is never empty. */
export const DEFAULT_PAYEES: Payee[] = [
  {
    id: 'cigra-leskovac',
    name: 'Čigra doo Leskovac',
    address: 'Bulevar oslobođenja 12, Leskovac',
    account: '840000000095584510',
  },
  {
    id: 'primer-beograd',
    name: 'Primer doo Beograd',
    address: 'Nemanjina 4, Beograd',
    account: '165000000000005574',
  },
];

const PAYEES_KEY = 'ips-qr.payees.v1';
const SELECTED_PAYEE_KEY = 'ips-qr.selected-payee.v1';

export function createPayeeId(): string {
  return `payee-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function loadPayees(): Promise<Payee[]> {
  try {
    const raw = await AsyncStorage.getItem(PAYEES_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is Payee =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Payee).id === 'string' &&
        typeof (item as Payee).name === 'string' &&
        typeof (item as Payee).account === 'string',
    );
  } catch {
    return [];
  }
}

export async function savePayees(payees: Payee[]): Promise<void> {
  try {
    await AsyncStorage.setItem(PAYEES_KEY, JSON.stringify(payees));
  } catch {
    // Persisting is best effort: the app keeps working with in-memory state.
  }
}

export async function loadSelectedPayeeId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(SELECTED_PAYEE_KEY);
  } catch {
    return null;
  }
}

export async function saveSelectedPayeeId(payeeId: string | null): Promise<void> {
  try {
    if (payeeId) {
      await AsyncStorage.setItem(SELECTED_PAYEE_KEY, payeeId);
    } else {
      await AsyncStorage.removeItem(SELECTED_PAYEE_KEY);
    }
  } catch {
    // Best effort, see savePayees.
  }
}

/** Tag N content: name on the first line, address on the second (both optional parts trimmed). */
export function payeeDisplayName(payee: Payee): string {
  return [payee.name, payee.address].filter(Boolean).join('\n');
}
