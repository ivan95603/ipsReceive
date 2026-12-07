package com.ivan.ipsreceive;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Receives a generated file from the web layer and opens the Android share sheet.
 *
 * WebView cannot save `Blob` downloads, so `src/uplatnicaExport.ts` sends the
 * PDF over as base64 when this bridge is available. The share sheet then lets
 * the user print it, send it to a bank app, save it to Files, and so on.
 *
 * Methods run on a WebView thread, so the chooser is started on the UI thread.
 */
public class FileShareBridge {

    static final String NAME = "ipsNative";

    private static final String AUTHORITY_SUFFIX = ".fileprovider";
    private static final String CACHE_DIR = "shared-files";

    private final MainActivity activity;

    FileShareBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void shareFile(String fileName, String mimeType, String base64) {
        final File file;
        try {
            file = writeToCache(fileName, base64);
        } catch (Exception error) {
            activity.runOnUiThread(() ->
                    Toast.makeText(activity, R.string.share_failed, Toast.LENGTH_LONG).show());
            return;
        }

        final String type = mimeType == null || mimeType.isEmpty()
                ? "application/pdf"
                : mimeType;

        activity.runOnUiThread(() -> {
            try {
                Uri uri = FileProvider.getUriForFile(
                        activity, activity.getPackageName() + AUTHORITY_SUFFIX, file);

                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(type);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(new ClipData(
                        file.getName(), new String[]{type}, new ClipData.Item(uri)));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                activity.startActivity(Intent.createChooser(send, file.getName()));
            } catch (Exception error) {
                Toast.makeText(activity, R.string.share_failed, Toast.LENGTH_LONG).show();
            }
        });
    }

    /** Keeps only one generated file so repeated exports cannot grow the cache. */
    private File writeToCache(String fileName, String base64) throws IOException {
        File dir = new File(activity.getCacheDir(), CACHE_DIR);
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IOException("Could not create " + dir);
        }

        File[] stale = dir.listFiles();
        if (stale != null) {
            for (File file : stale) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }

        String safeName = sanitize(fileName);
        File target = new File(dir, safeName);

        try (FileOutputStream out = new FileOutputStream(target)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
        }

        return target;
    }

    private static String sanitize(String fileName) {
        String name = fileName == null ? "" : fileName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (name.isEmpty() || name.startsWith(".")) {
            return "nalog-za-uplatu.pdf";
        }
        return name;
    }
}
