package com.antrenman.takip;

import android.app.Activity;
import android.content.Intent;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Google ile giriş ve yedekleme. Veriler kullanıcının kendi Google Drive'ındaki gizli uygulama klasöründe
 * (appDataFolder) tek bir dosya olarak durur; bu klasörü yalnızca bu uygulama görebilir.
 */
final class GoogleDrive {
    interface Done {
        void ok(String token);

        void fail(String why, boolean needSignIn);
    }

    static final int REQ_AUTH = 3;
    /* Eski ad bilerek korunuyor: değişirse Drive'daki mevcut yedek bulunamaz */
    private static final String FILE = "overout.json";
    private static final String API = "https://www.googleapis.com";
    private static final String SCOPE_APPDATA = "https://www.googleapis.com/auth/drive.appdata";
    private static final String SCOPE_EMAIL = "https://www.googleapis.com/auth/userinfo.email";
    private static final String SCOPE_PROFILE = "https://www.googleapis.com/auth/userinfo.profile";

    private final Activity act;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Done pending;

    GoogleDrive(Activity act) {
        this.act = act;
    }

    ExecutorService io() {
        return io;
    }

    /** Erişim anahtarı alır. interactive=false ise giriş ekranı açılmaz; izin yoksa needSignIn ile döner. */
    void authorize(boolean interactive, Done cb) {
        AuthorizationRequest req = AuthorizationRequest.builder()
                .setRequestedScopes(Arrays.asList(new Scope(SCOPE_APPDATA), new Scope(SCOPE_EMAIL), new Scope(SCOPE_PROFILE)))
                .build();
        Identity.getAuthorizationClient(act).authorize(req)
                .addOnSuccessListener(res -> {
                    if (!res.hasResolution()) {
                        cb.ok(res.getAccessToken());
                    } else if (!interactive) {
                        cb.fail("Google'a tekrar giriş yapman gerekiyor", true);
                    } else {
                        try {
                            pending = cb;
                            act.startIntentSenderForResult(res.getPendingIntent().getIntentSender(), REQ_AUTH, null, 0, 0, 0);
                        } catch (Exception e) {
                            pending = null;
                            cb.fail("Giriş ekranı açılamadı", false);
                        }
                    }
                })
                .addOnFailureListener(e -> cb.fail(describe(e), false));
    }

    /** Giriş ekranından dönüş. Bu istek bize aitse true döner. */
    boolean onResult(int request, int result, Intent data) {
        if (request != REQ_AUTH) return false;
        Done cb = pending;
        pending = null;
        if (cb == null) return true;
        /* Google ekranı hata verip kapandığında da sonuç "iptal" gelir; gerçek sebep (hata kodu) intent'in içindedir */
        if (data == null) {
            cb.fail("Giriş ekranı kapatıldı (sonuç " + result + ")", false);
            return true;
        }
        try {
            AuthorizationResult r = Identity.getAuthorizationClient(act).getAuthorizationResultFromIntent(data);
            if (r.getAccessToken() != null) cb.ok(r.getAccessToken());
            else cb.fail("Google izin vermedi (sonuç " + result + ")", false);
        } catch (Exception e) {
            cb.fail(describe(e) + (result != Activity.RESULT_OK ? " · sonuç " + result : ""), false);
        }
        return true;
    }

    private static String describe(Exception e) {
        if (e instanceof ApiException) {
            int code = ((ApiException) e).getStatusCode();
            if (code == 10) return "Google Cloud ayarı eksik: paket adı veya SHA-1 kayıtlı değil (kod 10)";
            if (code == 7) return "İnternet bağlantısı yok";
            if (code == 16 || code == 12501) return "Giriş iptal edildi (kod " + code + ")";
            String msg = e.getMessage();
            return "Giriş başarısız (kod " + code + ")" + (msg != null && !msg.isEmpty() ? ": " + msg : "");
        }
        return e.getMessage() == null ? "Giriş başarısız" : e.getMessage();
    }

    /* ---------- Drive işlemleri (arka planda çağrılır) ---------- */

    /** Hesabın e-postası ve profil fotoğrafının adresi: {email, picture} */
    static JSONObject user(String token) throws IOException {
        try {
            JSONObject u = new JSONObject(http("GET", API + "/oauth2/v3/userinfo", token, null, null));
            return new JSONObject().put("email", u.optString("email", "")).put("picture", u.optString("picture", ""));
        } catch (org.json.JSONException e) {
            throw new IOException("Hesap bilgisi okunamadı");
        }
    }

    private static String fileId(String token) throws IOException {
        String url = API + "/drive/v3/files?spaces=appDataFolder"
                + "&fields=" + URLEncoder.encode("files(id)", "UTF-8")
                + "&q=" + URLEncoder.encode("name='" + FILE + "'", "UTF-8");
        try {
            JSONArray files = new JSONObject(http("GET", url, token, null, null)).optJSONArray("files");
            return files != null && files.length() > 0 ? files.getJSONObject(0).getString("id") : null;
        } catch (org.json.JSONException e) {
            throw new IOException("Drive yanıtı okunamadı");
        }
    }

    /** Buluttaki yedeği döndürür; hiç yedek yoksa null. */
    static String download(String token) throws IOException {
        String id = fileId(token);
        return id == null ? null : http("GET", API + "/drive/v3/files/" + id + "?alt=media", token, null, null);
    }

    static void upload(String token, String json) throws IOException {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        String id = fileId(token);
        if (id != null) {
            http("PATCH", API + "/upload/drive/v3/files/" + id + "?uploadType=media", token, "application/json; charset=UTF-8", data);
            return;
        }
        String b = "overout_" + System.nanoTime();
        String meta = "{\"name\":\"" + FILE + "\",\"parents\":[\"appDataFolder\"]}";
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(("--" + b + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n--" + b
                + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        body.write(data);
        body.write(("\r\n--" + b + "--").getBytes(StandardCharsets.UTF_8));
        http("POST", API + "/upload/drive/v3/files?uploadType=multipart", token, "multipart/related; boundary=" + b, body.toByteArray());
    }

    private static String http(String method, String url, String token, String type, byte[] body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            if ("PATCH".equals(method)) {
                c.setRequestMethod("POST");
                c.setRequestProperty("X-HTTP-Method-Override", "PATCH");
            } else {
                c.setRequestMethod(method);
            }
            c.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", type);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) {
                    out.write(body);
                }
            }
            int code = c.getResponseCode();
            InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
            String text = in == null ? "" : new String(readAll(in), StandardCharsets.UTF_8);
            if (code == 401) throw new IOException("Google izni geçersiz (401). Çıkış yapıp tekrar giriş yap.");
            if (code == 403) throw new IOException("Drive erişimi reddedildi (403). Google Cloud'da Drive API açık mı?");
            if (code >= 400) throw new IOException("Google Drive hatası (" + code + ")");
            return text;
        } finally {
            c.disconnect();
        }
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
}
