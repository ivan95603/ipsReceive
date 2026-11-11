import AsyncStorage from '@react-native-async-storage/async-storage';

export type Language = 'sr-Latn' | 'sr-Cyrl' | 'en';

export const LANGUAGES: ReadonlyArray<{ id: Language; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'sr-Latn', label: 'Srpski' },
  { id: 'sr-Cyrl', label: 'Српски' },
];

const en = {
  'language.label': 'Language',

  'app.title': 'IPS QR Generator',
  'app.subtitle': 'Choose the value of every NBS IPS QR tag, then generate the code.',

  'payee.section': 'Payee',
  'payee.select': 'Select a payee',
  'payee.none': 'No payee selected',
  'payee.hint':
    'R → account number · N → name and address. Tap to choose another payee.',
  'payee.hintEmpty': 'Tap to pick one of your payees or add a new one.',
  'payee.chooseLabel': 'Choose payee',

  'payment.section': 'Payment',
  'payment.amount': 'Amount · I',
  'payment.amountPlaceholder': '1025,12',
  'payment.amountHint': 'Tag content → {{value}}',
  'payment.zeroAmountNote':
    'If the amount is 0,00, the banking app will most likely ask the payer to enter the amount after scanning.',
  'payment.code': 'Payment code · SF',
  'payment.purpose': 'Purpose · S (optional)',
  'payment.purposePlaceholder': 'Payment of invoice',
  'payment.purposeHint': 'Max 35 characters, single line',
  'payment.model': 'Model · RO',
  'payment.modelPlaceholder': '97',
  'payment.reference': 'Reference number · RO',
  'payment.referencePlaceholder': '14123412',
  'payment.autoIncrement': 'Auto-increment reference number',
  'payment.autoIncrementHint': 'Next reference number: {{value}}',

  'code.189': 'Cash',
  'code.289': 'Cashless',
  'code.221': 'Goods & services',
  'code.121': 'Goods & services (business)',
  'code.222': 'Public services',
  'code.122': 'Public services (business)',

  'payer.section': 'Payer · P (optional)',
  'payer.name': 'Name',
  'payer.namePlaceholder': 'Petar Petrović',
  'payer.address': 'Address',
  'payer.addressPlaceholder': 'Nemanjina 4, Beograd',

  'action.generate': 'Generate QR Code',
  'error.noPayee': 'Choose a payee first.',

  'qr.title': 'IPS QR Code',
  'qr.subtitle': 'Scan it with a banking app',
  'qr.close': 'Close',
  'qr.closeLabel': 'Close QR code overlay',

  'picker.title': 'Payees',
  'picker.newTitle': 'New payee',
  'picker.done': 'Done',
  'picker.close': 'Close',
  'picker.closeLabel': 'Close payee list',
  'picker.add': '+ Add new payee',
  'picker.remove': 'Remove',
  'picker.removeLabel': 'Remove {{name}}',
  'picker.confirmRemove': 'Remove {{name}}?',
  'picker.empty': 'No payees yet — add one below.',
  'picker.save': 'Save payee',
  'picker.cancel': 'Cancel',
  'picker.name': 'Name',
  'picker.namePlaceholder': 'Čigra doo Leskovac',
  'picker.addressOptional': 'Address (optional)',
  'picker.addressPlaceholder': 'Bulevar oslobođenja 12, Leskovac',
  'picker.account': 'Account number',
  'picker.accountPlaceholder': '840-955845-10',
  'picker.accountHint': '18 digits → {{value}}',
  'picker.selectLabel': 'Select {{name}}',
  'picker.errorName': 'The payee name is required.',
  'picker.errorAccount': 'The account number must contain 18 digits (e.g. 840-955845-10).',

  'issue.account.format':
    'R (account): must be exactly 18 digits — e.g. 840-955845-10 is written as 840000000095584510.',
  'issue.payee.required': 'N (payee): name is required.',
  'issue.payee.tooLong': 'N (payee): at most {{max}} characters (currently {{length}}).',
  'issue.payee.lines': 'N (payee): at most three lines are allowed.',
  'issue.payee.chars': 'N (payee): contains characters that are not allowed.',
  'issue.amount.required': 'I (amount): a value is required.',
  'issue.amount.length': 'I (amount): tag content must have between 5 and 18 characters.',
  'issue.paymentCode.format': 'SF (payment code): must be exactly three digits — e.g. 221.',
  'issue.purpose.tooLong': 'S (purpose): at most {{max}} characters (currently {{length}}).',
  'issue.purpose.chars': 'S (purpose): contains characters that are not allowed.',
  'issue.reference.model': 'RO (reference): model must be exactly two digits — e.g. 97, 11 or 00.',
  'issue.reference.required':
    'RO (reference): the reference credit number is required when a model is set.',
  'issue.reference.chars': 'RO (reference): only digits and dashes are allowed.',
  'issue.reference.length':
    'RO (reference): model and number together cannot exceed {{max}} characters.',
  'issue.reference.dashes97':
    'RO (reference): dashes are not allowed for reference numbers under model 97.',
  'issue.reference.trailingDash': 'RO (reference): the reference number cannot end with a dash.',
  'issue.payer.tooLong': 'P (payer): at most {{max}} characters (currently {{length}}).',
  'issue.payer.lines': 'P (payer): at most three lines are allowed.',
  'issue.payer.chars': 'P (payer): contains characters that are not allowed.',
} as const;

export type TranslationKey = keyof typeof en;

const srLatn: Record<TranslationKey, string> = {
  'language.label': 'Jezik',

  'app.title': 'IPS QR generator',
  'app.subtitle': 'Izaberite vrednost svakog NBS IPS QR polja, a zatim generišite kod.',

  'payee.section': 'Primalac',
  'payee.select': 'Izaberite primaoca',
  'payee.none': 'Primalac nije izabran',
  'payee.hint': 'R → broj računa · N → naziv i adresa. Dodirnite da izaberete drugog primaoca.',
  'payee.hintEmpty': 'Dodirnite da izaberete primaoca ili dodate novog.',
  'payee.chooseLabel': 'Izaberi primaoca',

  'payment.section': 'Plaćanje',
  'payment.amount': 'Iznos · I',
  'payment.amountPlaceholder': '1025,12',
  'payment.amountHint': 'Sadržaj polja → {{value}}',
  'payment.zeroAmountNote':
    'Ako je iznos 0,00, aplikacija banke će najverovatnije tražiti od platioca da unese iznos nakon skeniranja.',
  'payment.code': 'Šifra plaćanja · SF',
  'payment.purpose': 'Svrha plaćanja · S (nije obavezno)',
  'payment.purposePlaceholder': 'Plaćanje po računu',
  'payment.purposeHint': 'Najviše 35 znakova, jedan red',
  'payment.model': 'Model · RO',
  'payment.modelPlaceholder': '97',
  'payment.reference': 'Poziv na broj · RO',
  'payment.referencePlaceholder': '14123412',
  'payment.autoIncrement': 'Automatsko uvećanje poziva na broj',
  'payment.autoIncrementHint': 'Sledeći poziv na broj: {{value}}',

  'code.189': 'Gotovinsko',
  'code.289': 'Bezgotovinsko',
  'code.221': 'Roba i usluge',
  'code.121': 'Roba i usluge (pravna lica)',
  'code.222': 'Javne usluge',
  'code.122': 'Javne usluge (pravna lica)',

  'payer.section': 'Platilac · P (nije obavezno)',
  'payer.name': 'Naziv',
  'payer.namePlaceholder': 'Petar Petrović',
  'payer.address': 'Adresa',
  'payer.addressPlaceholder': 'Nemanjina 4, Beograd',

  'action.generate': 'Generiši QR kod',
  'error.noPayee': 'Prvo izaberite primaoca.',

  'qr.title': 'IPS QR kod',
  'qr.subtitle': 'Skenirajte ga u aplikaciji banke',
  'qr.close': 'Zatvori',
  'qr.closeLabel': 'Zatvori prikaz QR koda',

  'picker.title': 'Primaoci',
  'picker.newTitle': 'Novi primalac',
  'picker.done': 'Gotovo',
  'picker.close': 'Zatvori',
  'picker.closeLabel': 'Zatvori listu primalaca',
  'picker.add': '+ Dodaj primaoca',
  'picker.remove': 'Ukloni',
  'picker.removeLabel': 'Ukloni {{name}}',
  'picker.confirmRemove': 'Ukloniti {{name}}?',
  'picker.empty': 'Još nema primalaca — dodajte ga ispod.',
  'picker.save': 'Sačuvaj primaoca',
  'picker.cancel': 'Otkaži',
  'picker.name': 'Naziv',
  'picker.namePlaceholder': 'Čigra doo Leskovac',
  'picker.addressOptional': 'Adresa (nije obavezno)',
  'picker.addressPlaceholder': 'Bulevar oslobođenja 12, Leskovac',
  'picker.account': 'Broj računa',
  'picker.accountPlaceholder': '840-955845-10',
  'picker.accountHint': '18 cifara → {{value}}',
  'picker.selectLabel': 'Izaberi {{name}}',
  'picker.errorName': 'Naziv primaoca je obavezan.',
  'picker.errorAccount': 'Broj računa mora imati 18 cifara (npr. 840-955845-10).',

  'issue.account.format':
    'R (račun): mora imati tačno 18 cifara — npr. 840-955845-10 se piše kao 840000000095584510.',
  'issue.payee.required': 'N (primalac): naziv je obavezan.',
  'issue.payee.tooLong': 'N (primalac): najviše {{max}} znakova (trenutno {{length}}).',
  'issue.payee.lines': 'N (primalac): dozvoljena su najviše tri reda.',
  'issue.payee.chars': 'N (primalac): sadrži znakove koji nisu dozvoljeni.',
  'issue.amount.required': 'I (iznos): vrednost je obavezna.',
  'issue.amount.length': 'I (iznos): sadržaj polja mora imati između 5 i 18 znakova.',
  'issue.paymentCode.format': 'SF (šifra plaćanja): mora imati tačno tri cifre — npr. 221.',
  'issue.purpose.tooLong': 'S (svrha): najviše {{max}} znakova (trenutno {{length}}).',
  'issue.purpose.chars': 'S (svrha): sadrži znakove koji nisu dozvoljeni.',
  'issue.reference.model': 'RO (poziv na broj): model mora imati tačno dve cifre — npr. 97, 11 ili 00.',
  'issue.reference.required': 'RO (poziv na broj): broj je obavezan kada je model zadat.',
  'issue.reference.chars': 'RO (poziv na broj): dozvoljene su samo cifre i crtice.',
  'issue.reference.length': 'RO (poziv na broj): model i broj zajedno ne mogu preći {{max}} znakova.',
  'issue.reference.dashes97': 'RO (poziv na broj): crtice nisu dozvoljene za poziv na broj po modelu 97.',
  'issue.reference.trailingDash': 'RO (poziv na broj): broj ne može da se završi crticom.',
  'issue.payer.tooLong': 'P (platilac): najviše {{max}} znakova (trenutno {{length}}).',
  'issue.payer.lines': 'P (platilac): dozvoljena su najviše tri reda.',
  'issue.payer.chars': 'P (platilac): sadrži znakove koji nisu dozvoljeni.',
};

const srCyrl: Record<TranslationKey, string> = {
  'language.label': 'Језик',

  'app.title': 'ИПС QR генератор',
  'app.subtitle': 'Изаберите вредност сваког НБС ИПС QR поља, а затим генеришите код.',

  'payee.section': 'Прималац',
  'payee.select': 'Изаберите примаоца',
  'payee.none': 'Прималац није изабран',
  'payee.hint': 'R → број рачуна · N → назив и адреса. Додирните да изаберете другог примаоца.',
  'payee.hintEmpty': 'Додирните да изаберете примаоца или додате новог.',
  'payee.chooseLabel': 'Изабери примаоца',

  'payment.section': 'Плаћање',
  'payment.amount': 'Износ · I',
  'payment.amountPlaceholder': '1025,12',
  'payment.amountHint': 'Садржај поља → {{value}}',
  'payment.zeroAmountNote':
    'Ако је износ 0,00, апликација банке ће највероватније тражити од платиоца да унесе износ након скенирања.',
  'payment.code': 'Шифра плаћања · SF',
  'payment.purpose': 'Сврха плаћања · S (није обавезно)',
  'payment.purposePlaceholder': 'Плаћање по рачуну',
  'payment.purposeHint': 'Највише 35 знакова, један ред',
  'payment.model': 'Модел · RO',
  'payment.modelPlaceholder': '97',
  'payment.reference': 'Позив на број · RO',
  'payment.referencePlaceholder': '14123412',
  'payment.autoIncrement': 'Аутоматско увећање позива на број',
  'payment.autoIncrementHint': 'Следећи позив на број: {{value}}',

  'code.189': 'Готовинско',
  'code.289': 'Безготовинско',
  'code.221': 'Роба и услуге',
  'code.121': 'Роба и услуге (правна лица)',
  'code.222': 'Јавне услуге',
  'code.122': 'Јавне услуге (правна лица)',

  'payer.section': 'Платилац · P (није обавезно)',
  'payer.name': 'Назив',
  'payer.namePlaceholder': 'Петар Петровић',
  'payer.address': 'Адреса',
  'payer.addressPlaceholder': 'Немањина 4, Београд',

  'action.generate': 'Генериши QR код',
  'error.noPayee': 'Прво изаберите примаоца.',

  'qr.title': 'ИПС QR код',
  'qr.subtitle': 'Скенирајте га у апликацији банке',
  'qr.close': 'Затвори',
  'qr.closeLabel': 'Затвори приказ QR кода',

  'picker.title': 'Примаоци',
  'picker.newTitle': 'Нови прималац',
  'picker.done': 'Готово',
  'picker.close': 'Затвори',
  'picker.closeLabel': 'Затвори листу прималаца',
  'picker.add': '+ Додај примаоца',
  'picker.remove': 'Уклони',
  'picker.removeLabel': 'Уклони {{name}}',
  'picker.confirmRemove': 'Уклонити {{name}}?',
  'picker.empty': 'Још нема прималаца — додајте га испод.',
  'picker.save': 'Сачувај примаоца',
  'picker.cancel': 'Откажи',
  'picker.name': 'Назив',
  'picker.namePlaceholder': 'Чигра доо Лесковац',
  'picker.addressOptional': 'Адреса (није обавезно)',
  'picker.addressPlaceholder': 'Булевар ослобођења 12, Лесковац',
  'picker.account': 'Број рачуна',
  'picker.accountPlaceholder': '840-955845-10',
  'picker.accountHint': '18 цифара → {{value}}',
  'picker.selectLabel': 'Изабери {{name}}',
  'picker.errorName': 'Назив примаоца је обавезан.',
  'picker.errorAccount': 'Број рачуна мора имати 18 цифара (нпр. 840-955845-10).',

  'issue.account.format':
    'R (рачун): мора имати тачно 18 цифара — нпр. 840-955845-10 се пише као 840000000095584510.',
  'issue.payee.required': 'N (прималац): назив је обавезан.',
  'issue.payee.tooLong': 'N (прималац): највише {{max}} знакова (тренутно {{length}}).',
  'issue.payee.lines': 'N (прималац): дозвољена су највише три реда.',
  'issue.payee.chars': 'N (прималац): садржи знакове који нису дозвољени.',
  'issue.amount.required': 'I (износ): вредност је обавезна.',
  'issue.amount.length': 'I (износ): садржај поља мора имати између 5 и 18 знакова.',
  'issue.paymentCode.format': 'SF (шифра плаћања): мора имати тачно три цифре — нпр. 221.',
  'issue.purpose.tooLong': 'S (сврха): највише {{max}} знакова (тренутно {{length}}).',
  'issue.purpose.chars': 'S (сврха): садржи знакове који нису дозвољени.',
  'issue.reference.model': 'RO (позив на број): модел мора имати тачно две цифре — нпр. 97, 11 или 00.',
  'issue.reference.required': 'RO (позив на број): број је обавезан када је модел задат.',
  'issue.reference.chars': 'RO (позив на број): дозвољене су само цифре и цртице.',
  'issue.reference.length': 'RO (позив на број): модел и број заједно не могу прећи {{max}} знакова.',
  'issue.reference.dashes97': 'RO (позив на број): цртице нису дозвољене за позив на број по моделу 97.',
  'issue.reference.trailingDash': 'RO (позив на број): број не може да се заврши цртицом.',
  'issue.payer.tooLong': 'P (платилац): највише {{max}} знакова (тренутно {{length}}).',
  'issue.payer.lines': 'P (платилац): дозвољена су највише три реда.',
  'issue.payer.chars': 'P (платилац): садржи знакове који нису дозвољени.',
};

const TRANSLATIONS: Record<Language, Record<TranslationKey, string>> = {
  en,
  'sr-Latn': srLatn,
  'sr-Cyrl': srCyrl,
};

export type Translate = (
  key: TranslationKey,
  values?: Record<string, string | number>,
) => string;

export function createTranslator(language: Language): Translate {
  const table = TRANSLATIONS[language] ?? TRANSLATIONS.en;

  return (key, values) => {
    const template = table[key] ?? en[key] ?? key;
    if (!values) {
      return template;
    }
    return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
      name in values ? String(values[name]) : match,
    );
  };
}

/** Payment code labels are looked up as `code.<SF>` keys. */
export function paymentCodeLabelKey(code: string): TranslationKey {
  return `code.${code}` as TranslationKey;
}

const LANGUAGE_KEY = 'ips-qr.language.v1';

/** Best guess from the system locale; falls back to English. */
export function detectLanguage(): Language {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    if (locale.startsWith('sr')) {
      return locale.includes('latn') ? 'sr-Latn' : 'sr-Cyrl';
    }
  } catch {
    // Ignore: Intl is always available on supported runtimes.
  }
  return 'en';
}

export async function loadLanguage(): Promise<Language | null> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (stored === 'en' || stored === 'sr-Latn' || stored === 'sr-Cyrl') {
      return stored;
    }
  } catch {
    // Best effort: fall back to locale detection.
  }
  return null;
}

export async function saveLanguage(language: Language): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Best effort.
  }
}
