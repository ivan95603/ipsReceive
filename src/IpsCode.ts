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

/**
 * Validation problems are returned as stable codes plus optional values so the
 * UI can render them in the user's language.
 */
export type IpsIssueCode =
  | 'account.format'
  | 'payee.required'
  | 'payee.tooLong'
  | 'payee.lines'
  | 'payee.chars'
  | 'amount.required'
  | 'amount.length'
  | 'paymentCode.format'
  | 'purpose.tooLong'
  | 'purpose.chars'
  | 'reference.model'
  | 'reference.required'
  | 'reference.chars'
  | 'reference.length'
  | 'reference.dashes97'
  | 'reference.trailingDash'
  | 'payer.tooLong'
  | 'payer.lines'
  | 'payer.chars';

export type IpsIssue = {
  code: IpsIssueCode;
  values?: Record<string, string | number>;
};

export type IpsCodeCreateResult = {
  code: IpsCode | null;
  issues: IpsIssue[];
};

export class IpsCodeValidationError extends Error {
  readonly issues: IpsIssue[];

  constructor(issues: IpsIssue[]) {
    super(issues.map((issue) => issue.code).join(', '));
    this.name = 'IpsCodeValidationError';
    this.issues = issues;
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
export const PAYMENT_CODE_OPTIONS: ReadonlyArray<{ code: string }> = [
  { code: '189' },
  { code: '289' },
  { code: '221' },
  { code: '121' },
  { code: '222' },
  { code: '122' },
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
    const issues: IpsIssue[] = [];

    // Tag R — payee account: exactly 18 digits.
    const account = IpsCode.normalizeAccount(input.payeeAccount ?? '');
    if (!/^\d{18}$/.test(account)) {
      issues.push({ code: 'account.format' });
    }

    // Tag N — payee name: required, max 70 characters, max 3 lines.
    const payeeName = (input.payeeName ?? '').replace(/\r/g, '').trim();
    if (!payeeName) {
      issues.push({ code: 'payee.required' });
    } else {
      if (payeeName.length > MAX_LENGTH.payeeName) {
        issues.push({
          code: 'payee.tooLong',
          values: { max: MAX_LENGTH.payeeName, length: payeeName.length },
        });
      }
      if (payeeName.split('\n').length > 3) {
        issues.push({ code: 'payee.lines' });
      }
      if (!ALLOWED_TEXT_MULTILINE.test(payeeName)) {
        issues.push({ code: 'payee.chars' });
      }
    }

    // Tag I — currency and amount.
    const amount = IpsCode.formatAmount(input.amount ?? '');
    if (!amount) {
      issues.push({ code: 'amount.required' });
    } else if (amount.length < 5 || amount.length > 18) {
      issues.push({ code: 'amount.length' });
    }

    // Tag SF — payment code: exactly three digits.
    const paymentCode = (input.paymentCode ?? '').trim();
    if (!/^\d{3}$/.test(paymentCode)) {
      issues.push({ code: 'paymentCode.format' });
    }

    // Tag S — payment purpose: optional, single line, max 35 characters.
    const purpose = (input.purpose ?? '').replace(/\s*\n\s*/g, ' ').trim();
    if (purpose) {
      if (purpose.length > MAX_LENGTH.purpose) {
        issues.push({
          code: 'purpose.tooLong',
          values: { max: MAX_LENGTH.purpose, length: purpose.length },
        });
      }
      if (!ALLOWED_TEXT.test(purpose)) {
        issues.push({ code: 'purpose.chars' });
      }
    }

    // Tag RO — model and reference credit number.
    const referenceModel = (input.referenceModel ?? '').trim();
    const referenceNumber = (input.referenceNumber ?? '').replace(/\s/g, '');
    let reference = '';
    if (referenceModel || referenceNumber) {
      if (referenceModel && !/^\d{2}$/.test(referenceModel)) {
        issues.push({ code: 'reference.model' });
      }
      if (!referenceNumber) {
        issues.push({ code: 'reference.required' });
      } else if (!/^\d[\d-]*$/.test(referenceNumber)) {
        issues.push({ code: 'reference.chars' });
      }

      const model = referenceModel || '00';
      reference = `${model}${referenceNumber}`;

      if (reference.length > MAX_LENGTH.reference) {
        issues.push({
          code: 'reference.length',
          values: { max: MAX_LENGTH.reference },
        });
      }
      if (model === '97' && reference.includes('-')) {
        issues.push({ code: 'reference.dashes97' });
      }
      if (reference.endsWith('-')) {
        issues.push({ code: 'reference.trailingDash' });
      }
    }

    // Tag P — payer: optional, max 70 characters, max 3 lines.
    const payerName = (input.payerName ?? '').replace(/\r/g, '').trim();
    const payerAddress = (input.payerAddress ?? '').replace(/\r/g, '').trim();
    const payer = [payerName, payerAddress].filter(Boolean).join('\n');
    if (payer) {
      if (payer.length > MAX_LENGTH.payer) {
        issues.push({
          code: 'payer.tooLong',
          values: { max: MAX_LENGTH.payer, length: payer.length },
        });
      }
      if (payer.split('\n').length > 3) {
        issues.push({ code: 'payer.lines' });
      }
      if (!ALLOWED_TEXT_MULTILINE.test(payer)) {
        issues.push({ code: 'payer.chars' });
      }
    }

    if (issues.length > 0) {
      return { code: null, issues };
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
      issues: [],
    };
  }

  /** Same as {@link tryCreate} but throws {@link IpsCodeValidationError} on invalid input. */
  static create(input: IpsCodeInput): IpsCode {
    const { code, issues } = IpsCode.tryCreate(input);
    if (!code) {
      throw new IpsCodeValidationError(issues);
    }
    return code;
  }

  /** Returns the list of validation issues (empty when the input is valid). */
  static validate(input: IpsCodeInput): IpsIssue[] {
    return IpsCode.tryCreate(input).issues;
  }

  static isValid(input: IpsCodeInput): boolean {
    return IpsCode.tryCreate(input).code !== null;
  }

  // ------------------------------------------------------------------ helpers

  /**
   * Increments the trailing digits of a reference number, keeping the width
   * and leading zeroes ("000123" → "000124", "00009714-1342" → "00009714-1343").
   * Returns the value unchanged when it does not end with a digit.
   */
  static incrementReference(value: string): string {
    const match = /^(.*?)(\d+)$/.exec(value.trim());
    if (!match) {
      return value;
    }

    const [, prefix, digits] = match;
    const characters = digits.split('');

    for (let index = characters.length - 1; index >= 0; index -= 1) {
      if (characters[index] === '9') {
        characters[index] = '0';
      } else {
        characters[index] = String(Number(characters[index]) + 1);
        return `${prefix}${characters.join('')}`;
      }
    }

    // Every digit was a 9 (e.g. "99" → "100").
    return `${prefix}1${characters.join('')}`;
  }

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

    // Zero is a valid amount, but tag "I" must have at least 5 characters, so
    // amounts that would render as "RSD0" / "RSD5" get two decimals instead.
    if (!decimals && `${CURRENCY}${integer}`.length < 5) {
      return `${CURRENCY}${integer},00`;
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
