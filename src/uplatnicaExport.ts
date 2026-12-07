/**
 * Saves the "Nalog za uplatu" PDF built by {@link createUplatnicaPdf}.
 *
 * The app ships as a web bundle inside every shell (Electron, WKWebView,
 * Android WebView). Browsers and Electron get a regular download; the iOS and
 * Android shells receive the file over a JS bridge and open the share sheet.
 */
import { Asset } from 'expo-asset';

import boldFontModule from '../assets/fonts/Roboto-Bold.ttf';
import regularFontModule from '../assets/fonts/Roboto-Regular.ttf';
import { createUplatnicaPdf, type PdfFontBytes, type UplatnicaText } from './uplatnica';

type NativeFileBridge = { postMessage: (message: unknown) => void };

/** `window.ipsNative` is the Android shell's `FileShareBridge`. */
type AndroidFileBridge = {
  shareFile: (fileName: string, mimeType: string, base64: string) => void;
};

type FileBridgeScope = {
  ipsNative?: Partial<AndroidFileBridge>;
  webkit?: { messageHandlers?: { ipsShareFile?: NativeFileBridge } };
};

let fontsPromise: Promise<PdfFontBytes> | null = null;

/**
 * Hands the file to the native shell, which opens the system share sheet.
 * iOS uses `ipsShareFile`, Android uses `ipsNative.shareFile`.
 */
function shareThroughShell(fileName: string, base64: string): boolean {
  const scope = globalThis as FileBridgeScope;

  const android = scope.ipsNative;
  if (typeof android?.shareFile === 'function') {
    android.shareFile(fileName, 'application/pdf', base64);
    return true;
  }

  const ios = scope.webkit?.messageHandlers?.ipsShareFile;
  if (ios) {
    ios.postMessage({ fileName, mimeType: 'application/pdf', base64 });
    return true;
  }

  return false;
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

  // WebViews cannot save blob downloads, so the iOS/Android shells write the
  // file and open the system share sheet instead.
  if (shareThroughShell(fileName, toBase64(bytes))) {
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
