/**
 * NBS IPS QR code string generator.
 *
 * Implements the textual string described in the National Bank of Serbia
 * "Recommendations" document (2020):
 *
 *   K:PR|V:01|C:1|R:<18 digits>|N:<payee>|I:RSD<amount>|P:<payer>|SF:<code>|S:<purpose>|RO:<model+ref>
 *
 * Rules encoded here:
 *  - every field is a `tag:content` pair, tag and content separated by `:`
 *  - fields are separated by the pipe symbol `|`
 *  - the string never starts or ends with `|` and contains no trailing new line
 *  - optional tags are omitted entirely when empty (never `|S:|`)
 *  - tags are emitted in the prescribed order K, V, C, R, N, I, P, SF, S, RO
 */

/** Values the user can choose for the fields of the code. */
export type IpsCodeInput = {
  /** Tag R — payee account number. Dashes are allowed as input, e.g. `840-955845-10`. */
  payeeAccount: string;
  /** Tag N — payee name (and optionally the address on a new line). Max 70 characters, max 3 lines. */
  payeeName: string;
  /** Tag I — amount in RSD, e.g. `1250,50`, `1250.50` or `1250`. */
  amount: string;
  /** Tag SF — three digit payment code, e.g. `221`. */
  paymentCode: string;
  /** Tag S — payment purpose. Optional, max 35 characters. */
  purpose?: string;
  /** Tag RO — model under which the reference credit number is calculated, e.g. `97`. */
  referenceModel?: string;
  /** Tag RO — reference credit number without spaces, e.g. `14123412`. */
  referenceNumber?: string;
  /** Tag P — payer name / business name. Optional. */
  payerName?: string;
  /** Tag P — payer address (street, number, place). Optional. */
  payerAddress?: string;
};

export type IpsCodeCreateResult = {
  code: IpsCode | null;
  errors: string[];
};

export class IpsCodeValidationError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(errors.join('\n'));
    this.name = 'IpsCodeValidationError';
    this.errors = errors;
  }
}

/** Maximum content lengths prescribed by the recommendations. */
export const MAX_LENGTH = {
  payeeName: 70,
  payer: 70,
  purpose: 35,
  reference: 25,
} as const;

/** Payment codes from Annex 3 that are most frequently used in NBS IPS QR codes. */
export const PAYMENT_CODE_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: '189', label: 'Cash' },
  { code: '289', label: 'Cashless' },
  { code: '221', label: 'Goods & services' },
  { code: '121', label: 'Goods & services (business)' },
  { code: '222', label: 'Public services' },
  { code: '122', label: 'Public services (business)' },
];

/** Table of special characters allowed inside tag content. */
export const SPECIAL_CHARACTERS = '!"#$%&\'()*+,-./:;<=>?@[]^_`{}~„’“”';

const CURRENCY = 'RSD';
const ESCAPED_SPECIALS = SPECIAL_CHARACTERS.replace(/[\\^\]-]/g, '\\$&');
const ALLOWED_TEXT = new RegExp(`^[0-9A-Za-zČčĆćŽžŠšĐđ ${ESCAPED_SPECIALS}]+$`);
const ALLOWED_TEXT_MULTILINE = new RegExp(`^[0-9A-Za-zČčĆćŽžŠšĐđ \n${ESCAPED_SPECIALS}]+$`);

type NormalizedIpsCode = {
  account: string;
  payeeName: string;
  amount: string;
  paymentCode: string;
  payer: string;
  purpose: string;
  reference: string;
};

export class IpsCode {
  /** Tag order prescribed by the NBS recommendations. */
  static readonly TAG_ORDER = ['K', 'V', 'C', 'R', 'N', 'I', 'P', 'SF', 'S', 'RO'] as const;

  /** Fixed header of every NBS IPS QR code string. */
  static readonly HEADER = 'K:PR|V:01|C:1';

  static readonly CURRENCY = CURRENCY;
  static readonly SPECIAL_CHARACTERS = SPECIAL_CHARACTERS;
  static readonly MAX_LENGTH = MAX_LENGTH;

  private constructor(private readonly data: NormalizedIpsCode) {}

  // ---------------------------------------------------------------- factories

  /** Builds the code, or returns the validation errors instead of throwing. */
  static tryCreate(input: IpsCodeInput): IpsCodeCreateResult {
    const errors: string[] = [];

    // Tag R — payee account: exactly 18 digits.
    const account = IpsCode.normalizeAccount(input.payeeAccount ?? '');
    if (!/^\d{18}$/.test(account)) {
      errors.push(
        'R (account): must be exactly 18 digits — e.g. 840-955845-10 is written as 840000000095584510.',
      );
    }

    // Tag N — payee name: required, max 70 characters, max 3 lines.
    const payeeName = (input.payeeName ?? '').replace(/\r/g, '').trim();
    if (!payeeName) {
      errors.push('N (payee): name is required.');
    } else {
      if (payeeName.length > MAX_LENGTH.payeeName) {
        errors.push(
          `N (payee): at most ${MAX_LENGTH.payeeName} characters (currently ${payeeName.length}).`,
        );
      }
      if (payeeName.split('\n').length > 3) {
        errors.push('N (payee): at most three lines are allowed.');
      }
      if (!ALLOWED_TEXT_MULTILINE.test(payeeName)) {
        errors.push('N (payee): contains characters that are not allowed.');
      }
    }

    // Tag I — currency and amount.
    const amount = IpsCode.formatAmount(input.amount ?? '');
    if (!amount) {
      errors.push('I (amount): a value is required.');
    } else if (/^RSD0+([,.]0+)?$/.test(amount)) {
      errors.push('I (amount): must be greater than zero.');
    } else if (amount.length < 5 || amount.length > 18) {
      errors.push('I (amount): tag content must have between 5 and 18 characters.');
    }

    // Tag SF — payment code: exactly three digits.
    const paymentCode = (input.paymentCode ?? '').trim();
    if (!/^\d{3}$/.test(paymentCode)) {
      errors.push('SF (payment code): must be exactly three digits — e.g. 221.');
    }

    // Tag S — payment purpose: optional, single line, max 35 characters.
    const purpose = (input.purpose ?? '').replace(/\s*\n\s*/g, ' ').trim();
    if (purpose) {
      if (purpose.length > MAX_LENGTH.purpose) {
        errors.push(
          `S (purpose): at most ${MAX_LENGTH.purpose} characters (currently ${purpose.length}).`,
        );
      }
      if (!ALLOWED_TEXT.test(purpose)) {
        errors.push('S (purpose): contains characters that are not allowed.');
      }
    }

    // Tag RO — model and reference credit number.
    const referenceModel = (input.referenceModel ?? '').trim();
    const referenceNumber = (input.referenceNumber ?? '').replace(/\s/g, '');
    let reference = '';
    if (referenceModel || referenceNumber) {
      if (referenceModel && !/^\d{2}$/.test(referenceModel)) {
        errors.push('RO (reference): model must be exactly two digits — e.g. 97, 11 or 00.');
      }
      if (!referenceNumber) {
        errors.push('RO (reference): the reference credit number is required when a model is set.');
      } else if (!/^\d[\d-]*$/.test(referenceNumber)) {
        errors.push('RO (reference): only digits and dashes are allowed.');
      }

      const model = referenceModel || '00';
      reference = `${model}${referenceNumber}`;

      if (reference.length > MAX_LENGTH.reference) {
        errors.push(
          `RO (reference): model and number together cannot exceed ${MAX_LENGTH.reference} characters.`,
        );
      }
      if (model === '97' && reference.includes('-')) {
        errors.push('RO (reference): dashes are not allowed for reference numbers under model 97.');
      }
      if (reference.endsWith('-')) {
        errors.push('RO (reference): the reference number cannot end with a dash.');
      }
    }

    // Tag P — payer: optional, max 70 characters, max 3 lines.
    const payerName = (input.payerName ?? '').replace(/\r/g, '').trim();
    const payerAddress = (input.payerAddress ?? '').replace(/\r/g, '').trim();
    const payer = [payerName, payerAddress].filter(Boolean).join('\n');
    if (payer) {
      if (payer.length > MAX_LENGTH.payer) {
        errors.push(`P (payer): at most ${MAX_LENGTH.payer} characters (currently ${payer.length}).`);
      }
      if (payer.split('\n').length > 3) {
        errors.push('P (payer): at most three lines are allowed.');
      }
      if (!ALLOWED_TEXT_MULTILINE.test(payer)) {
        errors.push('P (payer): contains characters that are not allowed.');
      }
    }

    if (errors.length > 0) {
      return { code: null, errors };
    }

    return {
      code: new IpsCode({
        account,
        payeeName,
        amount,
        paymentCode,
        payer,
        purpose,
        reference,
      }),
      errors: [],
    };
  }

  /** Same as {@link tryCreate} but throws {@link IpsCodeValidationError} on invalid input. */
  static create(input: IpsCodeInput): IpsCode {
    const { code, errors } = IpsCode.tryCreate(input);
    if (!code) {
      throw new IpsCodeValidationError(errors);
    }
    return code;
  }

  /** Returns the list of validation errors (empty when the input is valid). */
  static validate(input: IpsCodeInput): string[] {
    return IpsCode.tryCreate(input).errors;
  }

  static isValid(input: IpsCodeInput): boolean {
    return IpsCode.tryCreate(input).code !== null;
  }

  // ------------------------------------------------------------------ helpers

  /**
   * Expands a dashed account number into the fixed 18 digit string, using the
   * rule from the recommendations: `BBB-XXXXXX-CC` becomes `BBB` followed by
   * the remaining digits left padded with zeroes to 15 places.
   *
   * 840-955845-10        -> 840000000095584510
   * 165-55-74            -> 165000000000005574
   * 310-1234567891211-86 -> 310123456789121186
   */
  static normalizeAccount(input: string): string {
    const value = String(input ?? '')
      .trim()
      .replace(/[\s\u00A0]/g, '');

    const dashed = /^(\d{3})-(\d+)-(\d+)$/.exec(value);
    if (dashed) {
      const [, bank, middle, check] = dashed;
      const rest = `${middle}${check}`;
      if (rest.length <= 15) {
        return `${bank}${rest.padStart(15, '0')}`;
      }
    }

    return value.replace(/\D/g, '');
  }

  /**
   * Formats an amount as tag "I" content: no space after the currency, a
   * decimal comma, at most two decimals. Returns an empty string when the
   * input holds no digits. Use {@link formatAmount | `IpsCode.formatAmount`}
   * for a live preview of the tag content.
   */
  static formatAmount(input: string): string {
    const raw = String(input ?? '')
      .trim()
      .replace(/[\s\u00A0]/g, '')
      .replace(/^RSD/i, '');

    if (!raw) {
      return '';
    }

    // Accept both `1.250,50` and `1250.50`; the decimal part is capped at 2 digits.
    const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
    const [integerRaw = '', decimalRaw = ''] = normalized.split('.');
    const integer = integerRaw.replace(/\D/g, '');
    const decimals = decimalRaw.replace(/\D/g, '').slice(0, 2);

    if (!integer) {
      return '';
    }

    return `${CURRENCY}${integer}${decimals ? `,${decimals}` : ''}`;
  }

  // ----------------------------------------------------------------- getters

  /** Tag R content — 18 digits. */
  get account(): string {
    return this.data.account;
  }

  /** Tag N content. */
  get payeeName(): string {
    return this.data.payeeName;
  }

  /** Tag I content, e.g. `RSD1025,12`. */
  get amount(): string {
    return this.data.amount;
  }

  /** Tag SF content. */
  get paymentCode(): string {
    return this.data.paymentCode;
  }

  /** Tag P content (empty when the payer is not used). */
  get payer(): string {
    return this.data.payer;
  }

  /** Tag S content (empty when not used). */
  get purpose(): string {
    return this.data.purpose;
  }

  /** Tag RO content (empty when not used). */
  get reference(): string {
    return this.data.reference;
  }

  /** The textual string that is encoded into the QR code. */
  get payload(): string {
    const parts = [
      `R:${this.data.account}`,
      `N:${this.data.payeeName}`,
      `I:${this.data.amount}`,
    ];

    if (this.data.payer) {
      parts.push(`P:${this.data.payer}`);
    }
    parts.push(`SF:${this.data.paymentCode}`);
    if (this.data.purpose) {
      parts.push(`S:${this.data.purpose}`);
    }
    if (this.data.reference) {
      parts.push(`RO:${this.data.reference}`);
    }

    return [IpsCode.HEADER, ...parts].join('|');
  }

  toString(): string {
    return this.payload;
  }

  toJSON(): string {
    return this.payload;
  }
}
