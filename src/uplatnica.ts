/**
 * Builds the printable "Nalog za uplatu" (payment order) that belongs to a
 * generated NBS IPS QR code:
 *
 *   page 1 — the payment order itself, with the QR code in the free corner
 *   page 2 — an explanation of the QR string: the raw text, plus a table that
 *            maps every tag to the value used and to what the tag means
 *
 * Everything is laid out in millimetres converted to PDF points. The module has
 * no React Native imports, so it can also be run straight from Node.
 */
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { create as createQrCode } from 'qrcode';

import type { Translate, TranslationKey } from './i18n';

/** Points per millimetre (72 points per inch, 25.4 mm per inch). */
const MM = 72 / 25.4;

/** A4 in landscape orientation — the format of the printed payment order. */
const PAGE = { width: 297, height: 210 } as const;
const MARGIN = 15;

const INK = rgb(0.07, 0.09, 0.15);
const MUTED = rgb(0.42, 0.46, 0.53);
const STROKE = rgb(0.25, 0.28, 0.33);
const PANEL = rgb(0.96, 0.97, 0.99);

/** Tags of the IPS QR string in the order prescribed by the recommendations. */
const TAG_ORDER = ['K', 'V', 'C', 'R', 'N', 'I', 'P', 'SF', 'S', 'RO'] as const;

export type UplatnicaText = {
  slipTitle: string;
  payer: string;
  purpose: string;
  payee: string;
  paymentCode: string;
  currency: string;
  amount: string;
  account: string;
  reference: string;
  seal: string;
  receivedAt: string;
  executedAt: string;
  qrCaption: string;
  qrHint: string;
  zeroAmountNote: string;
  explanationTitle: string;
  explanationNote: string;
  explanationDelimiters: string;
  payloadTitle: string;
  fieldsTitle: string;
  footer: string;
  noValue: string;
  columns: { tag: string; field: string; value: string; meaning: string };
  tags: ReadonlyArray<{ tag: string; title: string; meaning: string }>;
  pageLabel: (page: number, total: number) => string;
};

/** Raw font files (TrueType), embedded into the document. */
export type PdfFontBytes = { regular: Uint8Array; bold: Uint8Array };

type Align = 'left' | 'right' | 'center';
type Color = ReturnType<typeof rgb>;

type Context = { doc: PDFDocument; regular: PDFFont; bold: PDFFont };

/** Collects the translated labels the PDF needs. */
export function uplatnicaText(t: Translate): UplatnicaText {
  return {
    slipTitle: t('pdf.slip.title'),
    payer: t('pdf.slip.payer'),
    purpose: t('pdf.slip.purpose'),
    payee: t('pdf.slip.payee'),
    paymentCode: t('pdf.slip.paymentCode'),
    currency: t('pdf.slip.currency'),
    amount: t('pdf.slip.amount'),
    account: t('pdf.slip.account'),
    reference: t('pdf.slip.reference'),
    seal: t('pdf.slip.seal'),
    receivedAt: t('pdf.slip.receivedAt'),
    executedAt: t('pdf.slip.executedAt'),
    qrCaption: t('pdf.qr.caption'),
    qrHint: t('pdf.qr.hint'),
    zeroAmountNote: t('payment.zeroAmountNote'),
    explanationTitle: t('pdf.explanation.title'),
    explanationNote: t('pdf.explanation.note'),
    explanationDelimiters: t('pdf.explanation.delimiters'),
    payloadTitle: t('pdf.explanation.payload'),
    fieldsTitle: t('pdf.explanation.fields'),
    footer: t('pdf.footer'),
    noValue: '—',
    columns: {
      tag: t('pdf.table.tag'),
      field: t('pdf.table.field'),
      value: t('pdf.table.value'),
      meaning: t('pdf.table.meaning'),
    },
    tags: TAG_ORDER.map((tag) => ({
      tag,
      title: t(`pdf.tag.${tag}` as TranslationKey),
      meaning: t(`pdf.tag.${tag}.meaning` as TranslationKey),
    })),
    pageLabel: (page, total) => t('pdf.page', { page, total }),
  };
}

/** `840000000095584510` → `840-0000000955845-10` (3-13-2 digits). */
function formatAccount(account: string): string {
  const digits = String(account ?? '').replace(/\D/g, '');
  if (digits.length !== 18) {
    return String(account ?? '');
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 16)}-${digits.slice(16)}`;
}

/** `RSD1250,5` → `1.250,5` — the amount as it is written on paper. */
function formatAmount(amountTag: string): string {
  const [integer = '', decimals = ''] = String(amountTag ?? '')
    .replace(/^RSD/i, '')
    .split(',');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimals ? `${grouped},${decimals}` : grouped;
}

/** Splits the payload into tag → content pairs, e.g. `{ K: 'PR', R: '840…' }`. */
function parsePayload(payload: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const part of String(payload ?? '').split('|')) {
    const separator = part.indexOf(':');
    if (separator > 0) {
      values[part.slice(0, separator)] = part.slice(separator + 1);
    }
  }
  return values;
}

/** Builds the two-page payment order and returns the PDF file as bytes. */
export async function createUplatnicaPdf(
  payload: string,
  text: UplatnicaText,
  fonts: PdfFontBytes,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  const context: Context = {
    doc,
    regular: await doc.embedFont(fonts.regular, { subset: true }),
    bold: await doc.embedFont(fonts.bold, { subset: true }),
  };

  doc.setTitle(text.slipTitle);
  doc.setCreator('IPS Primi');
  doc.setProducer('IPS Primi');
  doc.setSubject(text.explanationTitle);

  drawSlipPage(context, payload, text);
  drawExplanationPage(context, payload, text);

  return doc.save();
}

// ------------------------------------------------------------------- drawing

const toPt = (millimetres: number) => millimetres * MM;

/** Bottom edge (PDF coordinates) of a box that starts `top` mm below the page top. */
const bottomOf = (top: number, height: number) => toPt(PAGE.height - top - height);

/** Removes characters that would break the single-line text handling. */
const sanitize = (value: string) =>
  String(value ?? '').replace(/\r/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ');

function drawText(
  page: PDFPage,
  value: string,
  x: number,
  top: number,
  size: number,
  font: PDFFont,
  color = INK,
  align: Align = 'left',
) {
  const content = sanitize(value);
  if (!content) {
    return 0;
  }

  const widthMm = font.widthOfTextAtSize(content, size) / MM;
  const anchor = align === 'right' ? x - widthMm : align === 'center' ? x - widthMm / 2 : x;

  page.drawText(content, {
    x: toPt(anchor),
    y: toPt(PAGE.height - top) - font.heightAtSize(size, { descender: false }),
    size,
    font,
    color,
  });

  return widthMm;
}

function drawLines(
  page: PDFPage,
  lines: string[],
  x: number,
  top: number,
  size: number,
  font: PDFFont,
  color: Color,
  lineHeight: number,
) {
  lines.forEach((line, index) =>
    drawText(page, line, x, top + index * lineHeight, size, font, color),
  );
}

function drawBox(
  page: PDFPage,
  x: number,
  top: number,
  width: number,
  height: number,
  options: { fill?: Color } = {},
) {
  page.drawRectangle({
    x: toPt(x),
    y: bottomOf(top, height),
    width: toPt(width),
    height: toPt(height),
    borderColor: STROKE,
    borderWidth: 0.6,
    ...(options.fill ? { color: options.fill } : {}),
  });
}

function drawRule(page: PDFPage, x1: number, x2: number, top: number) {
  page.drawLine({
    start: { x: toPt(x1), y: toPt(PAGE.height - top) },
    end: { x: toPt(x2), y: toPt(PAGE.height - top) },
    thickness: 0.6,
    color: STROKE,
  });
}

/** Greedy word wrap; words wider than the line are broken per character. */
function wrapText(value: string, font: PDFFont, size: number, widthMm: number): string[] {
  const maxWidth = toPt(widthMm);
  const lines: string[] = [];

  const breakWord = (word: string): string[] => {
    const parts: string[] = [];
    let current = '';
    for (const character of word) {
      if (current && font.widthOfTextAtSize(current + character, size) > maxWidth) {
        parts.push(current);
        current = character;
      } else {
        current += character;
      }
    }
    if (current) {
      parts.push(current);
    }
    return parts;
  };

  for (const paragraph of sanitize(value).split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) {
        lines.push(line);
      }
      const pieces = font.widthOfTextAtSize(word, size) > maxWidth ? breakWord(word) : [word];
      line = pieces.pop() ?? '';
      lines.push(...pieces);
    }
    if (line) {
      lines.push(line);
    }
  }

  return lines.length > 0 ? lines : [''];
}

/** Wraps the payload after the `|` delimiters and keeps the line breaks it contains. */
function wrapPayload(payload: string, font: PDFFont, size: number, widthMm: number): string[] {
  const maxWidth = toPt(widthMm);
  const lines: string[] = [];

  for (const paragraph of sanitize(payload).split('\n')) {
    const segments = paragraph
      .split('|')
      .map((segment, index, all) => (index < all.length - 1 ? `${segment}|` : segment));

    let line = '';
    for (const segment of segments) {
      if (font.widthOfTextAtSize(line + segment, size) <= maxWidth) {
        line += segment;
        continue;
      }
      if (line) {
        lines.push(line);
      }
      if (font.widthOfTextAtSize(segment, size) > maxWidth) {
        const pieces = wrapText(segment, font, size, widthMm);
        line = pieces.pop() ?? '';
        lines.push(...pieces);
      } else {
        line = segment;
      }
    }
    if (line) {
      lines.push(line);
    }
  }

  return lines.length > 0 ? lines : [''];
}

/** Shrinks the font, then cuts the text, until it fits a single line. */
function fitLine(value: string, font: PDFFont, size: number, widthMm: number, minSize = 6): string {
  let result = sanitize(value);
  let current = size;

  while (current > minSize && font.widthOfTextAtSize(result, current) > toPt(widthMm)) {
    current -= 0.25;
  }
  while (result.length > 1 && font.widthOfTextAtSize(`${result}…`, current) > toPt(widthMm)) {
    result = result.slice(0, -1);
  }

  return result;
}

/** Draws the QR modules as filled vectors — crisp at any print resolution. */
function drawQr(page: PDFPage, payload: string, left: number, top: number, sizeMm: number) {
  const { modules } = createQrCode(payload, { errorCorrectionLevel: 'M' });
  const quietZone = 3;
  const cell = sizeMm / (modules.size + quietZone * 2);
  const originX = left + quietZone * cell;
  const originTop = top + quietZone * cell;

  for (let row = 0; row < modules.size; row += 1) {
    let runStart = -1;

    for (let column = 0; column <= modules.size; column += 1) {
      const dark = column < modules.size && modules.get(row, column) === 1;

      if (dark && runStart < 0) {
        runStart = column;
      } else if (!dark && runStart >= 0) {
        // The tiny overlap hides hairline gaps between adjacent rows.
        page.drawRectangle({
          x: toPt(originX + runStart * cell),
          y: bottomOf(originTop + row * cell, cell),
          width: toPt((column - runStart) * cell) + 0.25,
          height: toPt(cell) + 0.25,
          color: INK,
        });
        runStart = -1;
      }
    }
  }
}

// ------------------------------------------------------------------ the slip

const isZeroAmount = (amountTag: string) => /^RSD0+(,0+)?$/.test(amountTag);

function drawSlipPage(context: Context, payload: string, text: UplatnicaText) {
  const { doc, regular, bold } = context;
  const page = doc.addPage([toPt(PAGE.width), toPt(PAGE.height)]);
  const values = parsePayload(payload);

  const leftX = MARGIN;
  const leftWidth = 163;
  const rightX = 190;
  const rightWidth = 92;
  const rightEdge = PAGE.width - MARGIN;

  const payeeLines = (values.N ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const payerLines = (values.P ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const reference = values.RO ?? '';

  drawText(page, text.slipTitle, rightEdge, 9, 15, bold, INK, 'right');

  // Divider between the payer/payee column and the amount column.
  page.drawLine({
    start: { x: toPt(184), y: toPt(PAGE.height - 16) },
    end: { x: toPt(184), y: toPt(PAGE.height - 152) },
    thickness: 0.6,
    color: STROKE,
  });

  // --- payer
  drawText(page, text.payer, leftX, 17, 7, regular, MUTED);
  drawBox(page, leftX, 20.5, leftWidth, 15);
  if (payerLines[0]) {
    drawText(page, fitLine(payerLines[0], bold, 10, leftWidth - 6), leftX + 3, 24, 10, bold);
  }
  if (payerLines[1]) {
    drawText(
      page,
      fitLine(payerLines.slice(1).join(', '), regular, 9, leftWidth - 6),
      leftX + 3,
      29.5,
      9,
      regular,
    );
  }

  // --- purpose
  drawText(page, text.purpose, leftX, 40.5, 7, regular, MUTED);
  drawBox(page, leftX, 44, leftWidth, 17);
  if (values.S) {
    drawText(page, fitLine(values.S, bold, 11, leftWidth - 6), leftX + 3, 50, 11, bold);
  }

  // --- payee
  drawText(page, text.payee, leftX, 65.5, 7, regular, MUTED);
  drawBox(page, leftX, 69, leftWidth, 26);
  if (payeeLines[0]) {
    drawText(page, fitLine(payeeLines[0], bold, 11, leftWidth - 6), leftX + 3, 74, 11, bold);
  }
  if (payeeLines[1]) {
    drawText(
      page,
      fitLine(payeeLines.slice(1).join(', '), bold, 9, leftWidth - 6),
      leftX + 3,
      81,
      9,
      bold,
    );
  }

  // The payer has to type the amount when the code carries 0,00.
  if (isZeroAmount(values.I ?? '') && text.zeroAmountNote) {
    drawLines(
      page,
      wrapText(text.zeroAmountNote, regular, 7.5, leftWidth),
      leftX,
      104,
      7.5,
      regular,
      MUTED,
      3.4,
    );
  }

  // --- signature and receipt lines
  drawRule(page, leftX, leftX + 85, 160);
  drawText(page, text.seal, leftX, 162.5, 7.5, regular, MUTED);

  drawRule(page, 100, 190, 188);
  drawText(page, text.receivedAt, 145, 190.5, 7.5, regular, MUTED, 'center');

  drawRule(page, 205, rightEdge, 188);
  drawText(page, text.executedAt, 243.5, 190.5, 7.5, regular, MUTED, 'center');

  // --- payment code, currency and amount
  drawText(page, text.paymentCode, rightX, 17, 7, regular, MUTED);
  drawBox(page, rightX, 20.5, 18, 15);
  drawText(page, values.SF ?? '', rightX + 9, 25, 11, bold, INK, 'center');

  drawText(page, text.currency, rightX + 24, 17, 7, regular, MUTED);
  drawBox(page, rightX + 24, 20.5, 17, 15);
  drawText(page, 'RSD', rightX + 32.5, 25, 11, bold, INK, 'center');

  drawText(page, text.amount, rightEdge, 17, 7, regular, MUTED, 'right');
  drawBox(page, rightX + 48, 20.5, 44, 15);
  drawText(page, formatAmount(values.I ?? ''), rightEdge - 3, 25, 11, bold, INK, 'right');

  // --- payee account
  drawText(page, text.account, rightX, 40.5, 7, regular, MUTED);
  drawBox(page, rightX, 44, rightWidth, 15);
  drawText(page, formatAccount(values.R ?? ''), rightEdge - 3, 49, 11, bold, INK, 'right');

  // --- model and reference number
  drawText(page, text.reference, rightX, 65.5, 7, regular, MUTED);
  drawBox(page, rightX, 69, 18, 15);
  drawText(page, reference.slice(0, 2), rightX + 9, 73.5, 11, bold, INK, 'center');
  drawBox(page, rightX + 22, 69, 70, 15);
  drawText(page, fitLine(reference.slice(2), bold, 10, 64), rightX + 25, 73.5, 10, bold);

  // --- QR code
  const qr = { top: 94, size: 56 };
  drawBox(page, rightX - 2, qr.top - 2, qr.size + 4, qr.size + 4);
  drawQr(page, payload, rightX, qr.top, qr.size);
  drawText(page, text.qrCaption, rightX, qr.top + qr.size + 3.5, 8, bold);
  drawLines(
    page,
    wrapText(text.qrHint, regular, 7, rightWidth),
    rightX,
    qr.top + qr.size + 8,
    7,
    regular,
    MUTED,
    3.2,
  );

  drawText(page, text.footer, leftX, 200, 6.5, regular, MUTED);
  drawText(page, text.pageLabel(1, 2), rightEdge, 200, 6.5, regular, MUTED, 'right');
}

// ------------------------------------------------------------ the explanation

/** Draws the tag table and returns the vertical position where it ended. */
function drawTagTable(
  context: Context,
  page: PDFPage,
  top: number,
  values: Record<string, string>,
  text: UplatnicaText,
): number {
  const { regular, bold } = context;

  const columns = [
    { x: MARGIN, width: 13 },
    { x: MARGIN + 13, width: 45 },
    { x: MARGIN + 58, width: 72 },
    { x: MARGIN + 130, width: 137 },
  ] as const;
  const padding = 2;
  const size = 7;
  const lineHeight = 3.3;
  const headerHeight = 7;

  drawBox(page, MARGIN, top, 267, headerHeight, { fill: PANEL });
  const header = [text.columns.tag, text.columns.field, text.columns.value, text.columns.meaning];
  header.forEach((label, index) => {
    drawText(page, label, columns[index].x + padding, top + 2.2, size, bold);
  });

  let cursor = top + headerHeight;

  for (const tag of text.tags) {
    const cells = [tag.tag, tag.title, values[tag.tag] ?? text.noValue, tag.meaning];
    const wrapped = cells.map((cell, index) =>
      wrapText(cell, regular, size, columns[index].width - padding * 2),
    );
    const lines = Math.max(...wrapped.map((cellLines) => cellLines.length));
    const rowHeight = lines * lineHeight + 3;

    drawRule(page, MARGIN, MARGIN + 267, cursor);
    wrapped.forEach((cellLines, index) => {
      drawLines(
        page,
        cellLines,
        columns[index].x + padding,
        cursor + 1.7,
        size,
        regular,
        INK,
        lineHeight,
      );
    });

    cursor += rowHeight;
  }

  // Column separators on top of the row rules.
  for (const column of columns.slice(1)) {
    page.drawLine({
      start: { x: toPt(column.x), y: toPt(PAGE.height - top) },
      end: { x: toPt(column.x), y: toPt(PAGE.height - cursor) },
      thickness: 0.5,
      color: STROKE,
    });
  }
  drawRule(page, MARGIN, MARGIN + 267, cursor);

  return cursor;
}

function drawExplanationPage(context: Context, payload: string, text: UplatnicaText) {
  const { doc, regular, bold } = context;
  const page = doc.addPage([toPt(PAGE.width), toPt(PAGE.height)]);
  const values = parsePayload(payload);

  const qrSize = 26;
  const qrX = PAGE.width - MARGIN - qrSize;

  drawText(page, text.explanationTitle, MARGIN, 12, 14, bold);
  drawQr(page, payload, qrX, 12, qrSize);
  drawText(page, text.qrCaption, qrX + qrSize / 2, 12 + qrSize + 3.5, 7, regular, MUTED, 'center');

  const noteWidth = qrX - MARGIN - 10;
  const noteLines = wrapText(text.explanationNote, regular, 8, noteWidth);
  drawLines(page, noteLines, MARGIN, 21, 8, regular, MUTED, 3.5);

  const delimiterLines = wrapText(text.explanationDelimiters, regular, 8, noteWidth);
  drawLines(page, delimiterLines, MARGIN, 21 + noteLines.length * 3.5 + 2, 8, regular, MUTED, 3.5);

  // --- the raw string
  drawText(page, text.payloadTitle, MARGIN, 44, 8.5, bold);
  const payloadLines = wrapPayload(payload, regular, 7.5, 261);
  const payloadHeight = Math.max(payloadLines.length * 3.5 + 6, 16);
  drawBox(page, MARGIN, 47, 267, payloadHeight, { fill: PANEL });
  drawLines(page, payloadLines, MARGIN + 3, 50, 7.5, regular, INK, 3.5);

  // --- the tag table
  const tableTop = 47 + payloadHeight + 9;
  drawText(page, text.fieldsTitle, MARGIN, tableTop, 8.5, bold);
  drawTagTable(context, page, tableTop + 5.5, values, text);

  drawText(page, text.footer, MARGIN, 200, 6.5, regular, MUTED);
  drawText(page, text.pageLabel(2, 2), PAGE.width - MARGIN, 200, 6.5, regular, MUTED, 'right');
}
