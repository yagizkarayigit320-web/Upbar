package com.antrenman.takip;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Arayüz assets klasöründeki sayfadır; bu sınıf veriyi cihaza yazar ve yedek dosyalarını yönetir. */
public class MainActivity extends Activity {
    private static final int REQ_EXPORT = 1;
    private static final int REQ_IMPORT = 2;
    private static final String PENDING = "pendingExport";

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#101112"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.evaluateJavascript("window.onAppResume && window.onAppResume()", null);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.handleBack ? window.handleBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    private AtomicFile dataFile() {
        return new AtomicFile(new File(getFilesDir(), "antrenman.json"));
    }

    private File exportFile() {
        return new File(getCacheDir(), PENDING);
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            if (out.size() > 10_000_000) throw new IOException("Dosya çok büyük");
        }
        return out.toByteArray();
    }

    private void call(String function, String argument) {
        web.evaluateJavascript("window." + function + "(" + JSONObject.quote(argument) + ")", null);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (request == REQ_EXPORT) {
                try (InputStream in = new java.io.FileInputStream(exportFile());
                     OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(readAll(in));
                }
                call("onNativeMessage", "Yedek kaydedildi");
            } else if (request == REQ_IMPORT) {
                try (InputStream in = getContentResolver().openInputStream(uri)) {
                    call("onImport", new String(readAll(in), StandardCharsets.UTF_8));
                }
            }
        } catch (Exception e) {
            call("onNativeMessage", "Dosya işlemi başarısız oldu");
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String load() {
            try {
                return new String(dataFile().readFully(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                return null;
            }
        }

        @JavascriptInterface
        public synchronized boolean save(String json) {
            AtomicFile file = dataFile();
            FileOutputStream out = null;
            try {
                out = file.startWrite();
                out.write(json.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(out);
                return true;
            } catch (IOException e) {
                if (out != null) file.failWrite(out);
                return false;
            }
        }

        /** Okunamayan veri üzerine yazılmadan önce kenara alınır. */
        @JavascriptInterface
        public void keepBroken(String raw) {
            try (FileOutputStream out = new FileOutputStream(new File(getFilesDir(), "antrenman-bozuk.json"))) {
                out.write(raw.getBytes(StandardCharsets.UTF_8));
            } catch (IOException ignored) {
            }
        }

        @JavascriptInterface
        public void exportData(String name, String json) {
            runOnUiThread(() -> {
                try (FileOutputStream out = new FileOutputStream(exportFile())) {
                    out.write(json.getBytes(StandardCharsets.UTF_8));
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/json")
                            .putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(i, REQ_EXPORT);
                } catch (Exception e) {
                    call("onNativeMessage", "Yedek alınamadı");
                }
            });
        }

        @JavascriptInterface
        public void importData() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("*/*");
                    startActivityForResult(i, REQ_IMPORT);
                } catch (Exception e) {
                    call("onNativeMessage", "Dosya seçici açılamadı");
                }
            });
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void setBars(String top, String bottom) {
            runOnUiThread(() -> {
                getWindow().setStatusBarColor(Color.parseColor(top));
                getWindow().setNavigationBarColor(Color.parseColor(bottom));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                web.setBackgroundColor(Color.parseColor(top));
            });
        }
    }
}
