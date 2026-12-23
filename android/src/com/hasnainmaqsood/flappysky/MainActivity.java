package com.hasnainmaqsood.flappysky;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Hosts the Flappy Sky web game in a fullscreen WebView.
 *
 * Game files are bundled in assets/www and served from a private HTTPS
 * origin, so ES modules, fonts and localStorage behave exactly as on the web
 * and the game works with no network connection.
 *
 * Game updates arrive inside the app (see GameUpdater): downloaded files are
 * served instead of the bundled ones from the next start.
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/index.html";
    private static final String ASSET_ROOT = "www";
    private static final String UPDATE_API_HOST = "api.github.com";

    private static final long CHECK_EVERY_MS = 2 * 60 * 1000;
    private static final long RESUME_GAP_MS = 20 * 1000;

    private WebView webView;
    private GameUpdater updater;
    private GameUpdater.Listener updateListener;
    /** Folder of a downloaded game update, or null for the files in the APK. */
    private File gameRoot;
    private boolean pendingInstall;
    private boolean resumed;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable periodicCheck = new Runnable() {
        @Override
        public void run() {
            if (resumed && updater != null) updater.check();
            handler.postDelayed(this, CHECK_EVERY_MS);
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        updater = GameUpdater.get(this);
        gameRoot = updater.prepareRoot();

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setHapticFeedbackEnabled(false);
        webView.setLongClickable(false);
        webView.setOnLongClickListener(v -> true);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " FlappySkyAndroid/" + versionName());

        webView.setWebViewClient(new GameClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new NativeBridge(), "FlappyNative");
        updateListener = new GameUpdater.Listener() {
            @Override
            public void onState(String json) {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('flappy-native-update',{detail:" + json + "}));", null);
                }
            }

            @Override
            public void onApkReady() {
                installApk();
            }
        };
        updater.setListener(updateListener);

        setContentView(webView);
        hideSystemBars();
        webView.loadUrl(START_URL);
        updater.check();
    }

    private String versionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.versionName;
        } catch (Exception e) {
            return "1";
        }
    }

    /* ------------------------------------------------------------ UI */

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /* ----------------------------------------------------- lifecycle */

    /* --------------------------------------------------------- updates */

    /** Called from the game (window.FlappyNative). Runs on a background thread. */
    private final class NativeBridge {
        @JavascriptInterface
        public String getInfo() {
            return "{\"shell\":" + GameUpdater.SHELL_VERSION
                    + ",\"apkCode\":" + updater.apkCode
                    + ",\"apkVersion\":\"" + updater.apkName + "\""
                    + ",\"game\":" + updater.activeBuild()
                    + ",\"gameVersion\":\"" + GameUpdater.versionName(updater.activeBuild()) + "\"}";
        }

        @JavascriptInterface
        public String getState() {
            return updater.state();
        }

        @JavascriptInterface
        public void check() {
            updater.check();
        }

        /** The game started: keep this version (otherwise it is rolled back). */
        @JavascriptInterface
        public void bootOk() {
            updater.bootOk();
        }

        /** Restarts the game on the newest downloaded files. */
        @JavascriptInterface
        public void restart() {
            runOnUiThread(() -> {
                if (!isFinishing()) recreate();
            });
        }

        @JavascriptInterface
        public void downloadApk() {
            updater.downloadApk();
        }

        @JavascriptInterface
        public void installApk() {
            runOnUiThread(MainActivity.this::installApk);
        }
    }

    /** Opens Android's installer on the downloaded APK. */
    private void installApk() {
        if (isFinishing() || !updater.apkFile().isFile()) return;
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            // First time only: Android asks the player to allow installs
            // from this app. We continue when they come back.
            pendingInstall = true;
            updater.publishApkPermission();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                pendingInstall = false;
                updater.publishApkReady();
            }
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(ApkProvider.uri(), ApkProvider.MIME);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(intent);
        } catch (Exception ignored) {
            // No installer available: the banner keeps its Install button.
        }
        updater.publishApkReady();
    }

    @Override
    protected void onPause() {
        resumed = false;
        handler.removeCallbacks(periodicCheck);
        if (webView != null) {
            webView.evaluateJavascript("window.flappyAppPause && window.flappyAppPause();", null);
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.resumeTimers();
            webView.onResume();
            webView.evaluateJavascript("window.flappyAppResume && window.flappyAppResume();", null);
        }
        hideSystemBars();
        resumed = true;
        if (pendingInstall) {
            pendingInstall = false;
            if (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) installApk();
            else updater.publishApkReady();
        }
        if (System.currentTimeMillis() - updater.lastCheck() > RESUME_GAP_MS) updater.check();
        handler.removeCallbacks(periodicCheck);
        handler.postDelayed(periodicCheck, CHECK_EVERY_MS);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(periodicCheck);
        if (updater != null) updater.clearListener(updateListener);
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView == null) {
            finish();
            return;
        }
        // Let the game decide: close a dialog, pause, or go back to the menu.
        webView.evaluateJavascript(
                "(window.flappyBack && window.flappyBack()) ? 'handled' : 'exit'",
                value -> {
                    if (value == null || !value.contains("handled")) finish();
                });
    }

    /* -------------------------------------------------- asset server */

    private final class GameClient extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("https".equals(uri.getScheme()) && UPDATE_API_HOST.equals(uri.getHost())) {
                // The only network call: the update check (js/updates.js)
                // asks GitHub whether a newer APK has been released.
                return null;
            }
            if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) {
                // The game itself is fully offline; never reach out elsewhere.
                return notFound();
            }
            String path = uri.getPath();
            if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
            if (path.contains("..")) return notFound();

            try {
                InputStream in = open(path);
                String mime = mimeFor(path);
                boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg");
                WebResourceResponse response = new WebResourceResponse(mime, text ? "utf-8" : null, in);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                headers.put("Access-Control-Allow-Origin", "https://" + HOST);
                response.setResponseHeaders(headers);
                return response;
            } catch (IOException e) {
                return notFound();
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (HOST.equals(uri.getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
                // No app can open this link; stay in the game.
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Recover from a crashed renderer instead of closing the app.
            if (webView != null) {
                webView.destroy();
                webView = null;
            }
            recreate();
            return true;
        }
    }

    /** A game file: from the downloaded update if there is one, else from the APK. */
    private InputStream open(String path) throws IOException {
        if (gameRoot != null) {
            File f = new File(gameRoot, path.substring(1));
            if (!f.getCanonicalPath().startsWith(gameRoot.getCanonicalPath() + File.separator)) {
                throw new IOException("outside");
            }
            return new FileInputStream(f);
        }
        return getAssets().open(ASSET_ROOT + path);
    }

    private static WebResourceResponse notFound() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8",
                new ByteArrayInputStream(new byte[0]));
        r.setStatusCodeAndReasonPhrase(404, "Not Found");
        return r;
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".txt") || p.endsWith(".md")) return "text/plain";
        return "application/octet-stream";
    }
}
