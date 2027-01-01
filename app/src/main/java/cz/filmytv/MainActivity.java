package cz.filmytv;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

public class MainActivity extends Activity {
    private static final String UPDATE_PREFIX = "https://gmprague-arch.github.io/filmy-tv/";
    private static final String INSTALL_STATUS = "cz.filmytv.INSTALL_STATUS";
    private WebView web;
    private volatile boolean installing;
    private volatile String pendingUrl, pendingSha;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0A0C1A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Native");
        PosterCache posters = new PosterCache(getCacheDir());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return posters.get(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // aplikace nikdy neodchází ze své stránky
            }
        });
        setContentView(web);
        web.requestFocus();
        web.loadUrl("file:///android_asset/index.html");
        IntentFilter filter = new IntentFilter(INSTALL_STATUS);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(installStatus, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(installStatus, filter);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    // výsledek instalace: potvrzovací okno otevíráme sami z popředí, systém ho za nás neotevře spolehlivě
    private final BroadcastReceiver installStatus = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                try {
                    startActivity(confirm);
                    toast("Potvrďte instalaci v okně televize.");
                } catch (Exception e) {
                    toast("Nepodařilo se otevřít potvrzení instalace: " + e.getMessage());
                }
            } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
                toast("Instalace byla zrušena.");
            } else if (status != PackageInstaller.STATUS_SUCCESS) {
                toast("Instalace se nepovedla: " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            }
        }
    };

    @Override
    protected void onResume() {
        super.onResume();
        // návrat z nastavení po povolení instalace: pokračovat bez dalšího klikání
        if (pendingUrl != null && getPackageManager().canRequestPackageInstalls()) startUpdate(pendingUrl, pendingSha);
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(installStatus);
        super.onDestroy();
    }

    private synchronized void startUpdate(String url, String sha256) {
        pendingUrl = null;
        if (installing) return;
        installing = true;
        toast("Stahuji novou verzi…");
        new Thread(() -> downloadAndInstall(url, sha256)).start();
    }

    private void toast(String text) {
        runOnUiThread(() -> web.evaluateJavascript("window.toast(" + JSONObject.quote(text) + ")", null));
    }

    private void downloadAndInstall(String url, String sha256) {
        PackageInstaller installer = getPackageManager().getPackageInstaller();
        int id = -1;
        try {
            PackageInstaller.SessionParams params =
                    new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(getPackageName());
            id = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(id)) {
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(20000);
                c.setReadTimeout(30000);
                try (InputStream in = c.getInputStream();
                     OutputStream out = session.openWrite("app.apk", 0, -1)) {
                    byte[] buffer = new byte[65536];
                    long total = c.getContentLengthLong(), done = 0;
                    int shown = 0;
                    for (int n; (n = in.read(buffer)) > 0; ) {
                        done += n;
                        if (total > 0 && done * 100 / total >= shown + 10) {
                            shown = (int) (done * 100 / total);
                            toast("Stahuji novou verzi… " + shown + " %");
                        }
                        out.write(buffer, 0, n);
                        digest.update(buffer, 0, n);
                    }
                    session.fsync(out);
                }
                StringBuilder hex = new StringBuilder();
                for (byte b : digest.digest()) hex.append(String.format("%02x", b & 0xff));
                if (!hex.toString().equals(sha256)) throw new Exception("stažený soubor je poškozený");
                Intent status = new Intent(INSTALL_STATUS).setPackage(getPackageName());
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
                toast("Instaluji…");
                session.commit(PendingIntent.getBroadcast(this, id, status, flags).getIntentSender());
            }
        } catch (Exception e) {
            if (id >= 0) {
                try { installer.abandonSession(id); } catch (Exception ignored) { }
            }
            toast("Aktualizace se nepovedla: " + e.getMessage());
        } finally {
            installing = false;
        }
    }

    private class Bridge {
        @JavascriptInterface
        public int versionCode() {
            return info() == null ? 0 : info().versionCode;
        }

        @JavascriptInterface
        public String versionName() {
            return info() == null ? "?" : info().versionName;
        }

        private PackageInfo info() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0);
            } catch (Exception e) {
                return null;
            }
        }

        /** Jedna stránka seznamu z gaytitulky.info; adresu skládá jen tato metoda. */
        @JavascriptInterface
        public void fetchPage(int page) {
            if (page < 1 || page > 2000) return;
            new Thread(() -> {
                String html = "";
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(
                            "https://www.gaytitulky.info/filmobanka/filmy-lokalizovane-do-cestiny?page=" + page).openConnection();
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "DuhoveKino (osobni pouziti)");
                    try (InputStream in = c.getInputStream()) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buffer = new byte[16384];
                        for (int n; (n = in.read(buffer)) > 0 && out.size() < 4_000_000; ) out.write(buffer, 0, n);
                        html = out.toString("UTF-8");
                    }
                } catch (Exception e) {
                    html = "";
                }
                String script = "window.gtPage(" + page + "," + JSONObject.quote(html) + ")";
                runOnUiThread(() -> web.evaluateJavascript(script, null));
            }).start();
        }

        @JavascriptInterface
        public void open(String url) {
            if (!url.startsWith("stremio:")) return;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (ActivityNotFoundException e) {
                toast("Stremio není v televizi nainstalované.");
            }
        }

        @JavascriptInterface
        public void install(String url, String sha256) {
            if (!url.startsWith(UPDATE_PREFIX) || installing) return;
            if (!getPackageManager().canRequestPackageInstalls()) {
                pendingUrl = url;
                pendingSha = sha256;
                toast("Povolte této aplikaci instalaci a vraťte se zpět.");
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName())));
                } catch (ActivityNotFoundException e) {
                    startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
                }
                return;
            }
            runOnUiThread(() -> startUpdate(url, sha256));
        }
    }
}
