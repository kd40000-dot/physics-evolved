/* SPDX-License-Identifier: MPL-2.0 */
package org.evolvemobile.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final String HOST = "pmotschmann.github.io";
    private static final String HOME = "https://" + HOST + "/Evolve/";
    private static final int PICK = 10, EXPORT = 11;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private String pendingExport;

    private static boolean local(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) &&
            (u.getPort() == -1 || u.getPort() == 443);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WebViewAssetLoader.AssetsPathHandler assets = new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().setDomain(HOST)
            .addPathHandler("/Evolve/", path -> assets.handle(path.isEmpty() ? "index.html" : path))
            .addPathHandler("/lib/", path -> assets.handle("lib/" + path))
            .addPathHandler("/font/", path -> assets.handle("font/" + path)).build();
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBlockNetworkLoads(true);
        settings.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse response = local(request.getUrl()) ? loader.shouldInterceptRequest(request.getUrl()) : null;
                return response != null ? response : new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (local(u) && u.getPath() != null && u.getPath().startsWith("/Evolve/")) return false;
                Toast.makeText(MainActivity.this, "External links are disabled in offline mode.", Toast.LENGTH_SHORT).show();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                try { startActivityForResult(params.createIntent(), PICK); }
                catch (Exception e) { picker.onReceiveValue(null); picker = null; }
                return true;
            }
        });
        // Only packaged pages can load. This bridge offers a user-confirmed text export, never arbitrary file access.
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void exportText(String name, String text) {
                if (text == null || text.length() > 16000000 || name == null || !name.matches("evolve-[0-9-]+[.]txt")) return;
                runOnUiThread(() -> {
                    if (pendingExport != null) return;
                    pendingExport = text;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("text/plain")
                        .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE, name);
                    try { startActivityForResult(i, EXPORT); }
                    catch (Exception e) { pendingExport = null; }
                });
            }
        }, "PhysicsEvolvedAndroid");
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK && picker != null) {
            picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picker = null;
        } else if (request == EXPORT) {
            String content = pendingExport;
            pendingExport = null;
            if (content != null && result == RESULT_OK && data != null && data.getData() != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    if (out == null) throw new java.io.IOException("No stream");
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                    Toast.makeText(this, "Save exported", Toast.LENGTH_SHORT).show();
                } catch (Exception e) { Toast.makeText(this, "Export failed", Toast.LENGTH_LONG).show(); }
            }
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state); web.saveState(state);
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("typeof window.peHandleBack === 'function' && window.peHandleBack()", result -> {
            if ("true".equals(result)) return;
            if (web.canGoBack()) web.goBack(); else super.onBackPressed();
        });
    }
    @Override protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.peSetForeground && window.peSetForeground(false)", result -> {});
        web.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.peSetForeground && window.peSetForeground(true)", result -> {});
    }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
