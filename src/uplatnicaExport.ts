/**
 * Saves the "Nalog za uplatu" PDF built by {@link createUplatnicaPdf}.
 *
 * The app ships as a web bundle inside every shell (Electron, WKWebView,
 * Android WebView), so a blob download is enough to hand the file over.
 */
import { Asset } from 'expo-asset';

import boldFontModule from '../assets/fonts/Roboto-Bold.ttf';
import regularFontModule from '../assets/fonts/Roboto-Regular.ttf';
import { createUplatnicaPdf, type PdfFontBytes, type UplatnicaText } from './uplatnica';

let fontsPromise: Promise<PdfFontBytes> | null = null;

async function loadFont(moduleId: number): Promise<Uint8Array> {
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();

  const response = await fetch(asset.localUri ?? asset.uri);
  if (!response.ok) {
    throw new Error(`Font could not be loaded (${response.status}).`);
  }

  return new Uint8Array(await response.arrayBuffer());
}

function loadFonts(): Promise<PdfFontBytes> {
  if (!fontsPromise) {
    fontsPromise = Promise.all([loadFont(regularFontModule), loadFont(boldFontModule)])
      .then(([regular, bold]) => ({ regular, bold }))
      .catch((error: unknown) => {
        fontsPromise = null;
        throw error;
      });
  }

  return fontsPromise;
}

/** Suggested file name for a generated payment order. */
export function uplatnicaFileName(payload: string): string {
  const reference = /(?:^|\|)RO:([^|]+)/.exec(payload)?.[1] ?? '';
  const suffix = reference.replace(/[^0-9A-Za-z-]+/g, '');
  return suffix ? `nalog-za-uplatu-${suffix}.pdf` : 'nalog-za-uplatu.pdf';
}

/** Generates the payment order and triggers the browser/Electron download. */
export async function saveUplatnicaPdf(
  payload: string,
  text: UplatnicaText,
): Promise<void> {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc) {
    throw new Error('Saving PDF files is not supported on this platform.');
  }

  const bytes = await createUplatnicaPdf(payload, text, await loadFonts());
  // Copy into a fresh buffer so the blob never references a larger backing store.
  const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  try {
    const link = doc.createElement('a');
    link.href = url;
    link.download = uplatnicaFileName(payload);
    link.rel = 'noopener';
    doc.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2_000);
  }
}
