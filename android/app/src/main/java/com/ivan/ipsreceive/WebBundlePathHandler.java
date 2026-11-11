package com.ivan.ipsreceive;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Log;

import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * Serves the exported web build (assets/www) from the site root.
 *
 * The Expo export references its assets with absolute paths ("/_expo/..."), so
 * the whole bundle must be reachable from "/" — mapping only "/assets/" is not
 * enough.
 */
final class WebBundlePathHandler implements WebViewAssetLoader.PathHandler {

    private static final String TAG = "WebBundlePathHandler";
    private static final Map<String, String> MIME_TYPES = new HashMap<>();

    static {
        MIME_TYPES.put("html", "text/html");
        MIME_TYPES.put("js", "text/javascript");
        MIME_TYPES.put("mjs", "text/javascript");
        MIME_TYPES.put("css", "text/css");
        MIME_TYPES.put("json", "application/json");
        MIME_TYPES.put("map", "application/json");
        MIME_TYPES.put("svg", "image/svg+xml");
        MIME_TYPES.put("png", "image/png");
        MIME_TYPES.put("jpg", "image/jpeg");
        MIME_TYPES.put("jpeg", "image/jpeg");
        MIME_TYPES.put("ico", "image/x-icon");
        MIME_TYPES.put("ttf", "font/ttf");
        MIME_TYPES.put("otf", "font/otf");
        MIME_TYPES.put("woff", "font/woff");
        MIME_TYPES.put("woff2", "font/woff2");
    }

    private final Context context;

    WebBundlePathHandler(Context context) {
        this.context = context;
    }

    @Override
    public android.webkit.WebResourceResponse handle(String path) {
        String assetPath = "www/" + (path.isEmpty() ? "index.html" : path);

        try {
            InputStream stream = context.getAssets().open(assetPath, AssetManager.ACCESS_STREAMING);
            return new android.webkit.WebResourceResponse(
                    mimeTypeFor(assetPath),
                    null,
                    200,
                    "OK",
                    Collections.singletonMap("Cache-Control", "no-cache"),
                    stream);
        } catch (IOException error) {
            Log.w(TAG, "Missing asset: " + assetPath);
            return null;
        }
    }

    private static String mimeTypeFor(String assetPath) {
        int dot = assetPath.lastIndexOf('.');
        if (dot >= 0) {
            String extension = assetPath.substring(dot + 1).toLowerCase();
            String mimeType = MIME_TYPES.get(extension);
            if (mimeType != null) {
                return mimeType;
            }
        }
        return "application/octet-stream";
    }
}
