package com.antrenman.takip;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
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
    private GoogleDrive drive;
    private HealthSteps health;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        drive = new GoogleDrive(this);
        health = new HealthSteps(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#15171a"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        /* Basılı tutma yalnızca yazı alanlarında çalışır (yapıştır menüsü için); diğer yerlerde engellenir */
        web.setOnLongClickListener(v -> web.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
        web.setHapticFeedbackEnabled(false);
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.evaluateJavascript("window.onAppResume && window.onAppResume()", null);
    }

    /** Uygulamadan çıkarken bekleyen buluta yükleme hemen yapılır */
    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.onAppPause && window.onAppPause()", null);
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

    /** Arka plandan sayfaya sonuç gönderir: {ok, error, needSignIn, ...} */
    private void reply(String function, boolean ok, String key, Object value, String error, boolean needSignIn) {
        JSONObject r = new JSONObject();
        try {
            r.put("ok", ok);
            if (key != null) r.put(key, value == null ? JSONObject.NULL : value);
            if (error != null) r.put("error", error);
            r.put("needSignIn", needSignIn);
        } catch (org.json.JSONException ignored) {
        }
        String s = r.toString();
        runOnUiThread(() -> call(function, s));
    }

    /** Erişim anahtarını alıp işi arka planda yapar; hata olursa sayfaya bildirir. */
    private interface DriveJob {
        void run(String token) throws Exception;
    }

    private void withDrive(boolean interactive, String function, DriveJob job) {
        runOnUiThread(() -> drive.authorize(interactive, new GoogleDrive.Done() {
            @Override
            public void ok(String token) {
                drive.io().execute(() -> {
                    try {
                        job.run(token);
                    } catch (Exception e) {
                        reply(function, false, null, null, e.getMessage() == null ? "Bağlantı hatası" : e.getMessage(), false);
                    }
                });
            }

            @Override
            public void fail(String why, boolean needSignIn) {
                reply(function, false, null, null, why, needSignIn);
            }
        }));
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (drive.onResult(request, result, data)) return;
        if (request == HealthSteps.REQ_PERMISSION) {
            web.evaluateJavascript("window.onStepsPermission && window.onStepsPermission()", null);
            return;
        }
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

    /** Android 14+ adım izni sonucu */
    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == HealthSteps.REQ_PERMISSION) {
            web.evaluateJavascript("window.onStepsPermission && window.onStepsPermission()", null);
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

        /* ---------- Google ile giriş ve bulut yedeği ---------- */

        /** Giriş ekranını açar; sonuç window.onGoogle({ok, user: {email, picture}}) ile gelir. */
        @JavascriptInterface
        public void googleSignIn() {
            withDrive(true, "onGoogle", token -> reply("onGoogle", true, "user", GoogleDrive.user(token), null, false));
        }

        /** Buluttaki yedeği okur (giriş ekranı açmadan); sonuç window.onCloudLoad({ok, data}) ile gelir. */
        @JavascriptInterface
        public void cloudLoad() {
            withDrive(false, "onCloudLoad", token -> reply("onCloudLoad", true, "data", GoogleDrive.download(token), null, false));
        }

        /** Verileri buluta yazar; sonuç window.onCloudSave({ok}) ile gelir. */
        @JavascriptInterface
        public void cloudSave(String json) {
            withDrive(false, "onCloudSave", token -> {
                GoogleDrive.upload(token, json);
                reply("onCloudSave", true, null, null, null, false);
            });
        }

        /* ---------- Adımlar (Health Connect) ---------- */

        /** Son 7 günün adımları; sonuç window.onSteps({status, days}) ile gelir. */
        @JavascriptInterface
        public void stepsLoad() {
            runOnUiThread(() -> {
                try {
                    health.load(json -> call("onSteps", json));
                } catch (Exception e) {
                    call("onSteps", "{\"status\":\"error\",\"error\":\"Health Connect açılamadı\"}");
                }
            });
        }

        @JavascriptInterface
        public void stepsPermission() {
            runOnUiThread(() -> {
                try {
                    health.requestPermission();
                } catch (Exception e) {
                    call("onNativeMessage", "İzin ekranı açılamadı");
                }
            });
        }

        @JavascriptInterface
        public void healthInstall() {
            runOnUiThread(() -> {
                try {
                    health.openStore();
                } catch (Exception e) {
                    call("onNativeMessage", "Play Store açılamadı");
                }
            });
        }

        /** "Panodan yapıştır" butonu: panodaki yazıyı döndürür (yoksa boş). */
        @JavascriptInterface
        public String clipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                ClipData clip = cm == null ? null : cm.getPrimaryClip();
                if (clip == null || clip.getItemCount() == 0) return "";
                CharSequence text = clip.getItemAt(0).coerceToText(MainActivity.this);
                return text == null ? "" : text.toString();
            } catch (Exception e) {
                return "";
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
                /* Geçersiz bir renk uygulamayı çökertmesin */
                try {
                    getWindow().setStatusBarColor(Color.parseColor(top));
                    getWindow().setNavigationBarColor(Color.parseColor(bottom));
                    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                    web.setBackgroundColor(Color.parseColor(top));
                } catch (Exception ignored) {
                }
            });
        }
    }
}
