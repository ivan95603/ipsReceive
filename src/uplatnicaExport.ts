/**
 * Saves the "Nalog za uplatu" PDF built by {@link createUplatnicaPdf}.
 *
 * The app ships as a web bundle inside every shell (Electron, WKWebView,
 * Android WebView). Browsers and Electron get a regular download; the iOS shell
 * receives the file through its `ipsShareFile` handler and opens the share sheet.
 */
import { Asset } from 'expo-asset';

import boldFontModule from '../assets/fonts/Roboto-Bold.ttf';
import regularFontModule from '../assets/fonts/Roboto-Regular.ttf';
import { createUplatnicaPdf, type PdfFontBytes, type UplatnicaText } from './uplatnica';

type NativeFileBridge = { postMessage: (message: unknown) => void };

let fontsPromise: Promise<PdfFontBytes> | null = null;

/** The iOS shell registers `ipsShareFile` to open the share sheet for files. */
function nativeFileBridge(): NativeFileBridge | null {
  const bridge = (
    globalThis as {
      webkit?: { messageHandlers?: { ipsShareFile?: NativeFileBridge } };
    }
  ).webkit?.messageHandlers?.ipsShareFile;

  return bridge ?? null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}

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
  const fileName = uplatnicaFileName(payload);
  const bytes = await createUplatnicaPdf(payload, text, await loadFonts());

  // WKWebView cannot save blob downloads, so the iOS shell writes the file and
  // opens the system share sheet instead.
  const bridge = nativeFileBridge();
  if (bridge) {
    bridge.postMessage({ fileName, mimeType: 'application/pdf', base64: toBase64(bytes) });
    return;
  }

  const doc = (globalThis as { document?: Document }).document;
  if (!doc) {
    throw new Error('Saving PDF files is not supported on this platform.');
  }

  // Copy into a fresh buffer so the blob never references a larger backing store.
  const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  try {
    const link = doc.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    doc.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2_000);
  }
}
