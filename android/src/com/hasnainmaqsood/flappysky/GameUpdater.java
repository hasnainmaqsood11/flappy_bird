package com.hasnainmaqsood.flappysky;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Keeps the game up to date from inside the app.
 *
 * Game updates: every CI build publishes the game's web files (game.zip),
 * a small manifest (game.json) and an ECDSA signature of that manifest
 * (game.sig) next to the APK. The app checks the manifest, verifies the
 * signature with the public key below, downloads the zip, checks its
 * SHA-256 against the signed manifest and unpacks it into private storage.
 * The new files are used from the next start, so the game asks the player
 * to restart. A version that never manages to start is rolled back.
 *
 * App updates: when a build needs newer native code (its minShell is above
 * SHELL_VERSION), the new APK is downloaded inside the app, checked (same
 * package, same signing key, newer version) and handed to Android's
 * installer.
 */
final class GameUpdater {

    /**
     * Version of the native side the game talks to. Raise it whenever a
     * change here or in MainActivity would break older game code, or newer
     * game code needs something only a new APK has: apps with a lower
     * value are then asked to install the new APK instead.
     */
    static final int SHELL_VERSION = 2;

    private static final String BASE =
            "https://github.com/hasnainmaqsood11/flappy_bird/releases/download/apk-latest/";

    /** Public half of the game-update signing key (ECDSA P-256). */
    private static final String PUBLIC_KEY =
            "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEylSdebYKF9l/BjKPgkrR6WIPchRBZHIaoKnvAWkHAGuI4Sist6ngmuIn53kIbW5rarmuK4mHqPiPZT7ObOaliA==";

    static final String APK_FILE = "FlappySky.apk";
    private static final long MAX_ZIP = 40L * 1024 * 1024;
    private static final long MAX_APK = 80L * 1024 * 1024;

    interface Listener {
        void onState(String json);

        void onApkReady();
    }

    private static GameUpdater instance;

    static synchronized GameUpdater get(Context context) {
        if (instance == null) instance = new GameUpdater(context.getApplicationContext());
        return instance;
    }

    private final Context ctx;
    private final SharedPreferences prefs;
    private final ExecutorService checks = Executors.newSingleThreadExecutor();
    private final ExecutorService apkJobs = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean checking = new AtomicBoolean(false);
    private final AtomicBoolean apkBusy = new AtomicBoolean(false);

    final int apkCode;
    final String apkName;
    private int activeBuild;
    private volatile String state = "{\"state\":\"idle\"}";
    private volatile Listener listener;
    private volatile long lastCheck;

    private GameUpdater(Context context) {
        ctx = context;
        prefs = context.getSharedPreferences("game-updates", Context.MODE_PRIVATE);
        int code = 1;
        String name = "1";
        try {
            @SuppressWarnings("deprecation")
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            code = info.versionCode;
            name = info.versionName;
        } catch (Exception ignored) {
            // keep defaults
        }
        apkCode = code;
        apkName = name;
        activeBuild = apkCode;
    }

    void setListener(Listener l) {
        listener = l;
    }

    /** Forgets l, unless a newer screen has already replaced it. */
    void clearListener(Listener l) {
        if (listener == l) listener = null;
    }

    /* -------------------------------------------------------- startup */

    private File gameDir() {
        return new File(ctx.getFilesDir(), "game");
    }

    private File dirFor(int build) {
        return new File(gameDir(), String.valueOf(build));
    }

    private boolean validDir(int build) {
        return build > 0 && new File(dirFor(build), "index.html").isFile();
    }

    /**
     * Picks the game files for this start: a downloaded update that is ready
     * becomes active now. Returns its folder, or null for the files inside
     * the APK.
     */
    synchronized File prepareRoot() {
        SharedPreferences.Editor e = prefs.edit();
        int active = prefs.getInt("active", 0);
        int ready = prefs.getInt("ready", 0);
        if (ready > Math.max(active, apkCode) && validDir(ready)) {
            active = ready;
            e.putInt("trials", 0);
        }
        e.remove("ready");
        // A newly installed APK carries files at least as new: use those.
        if (active <= apkCode || !validDir(active)) active = 0;

        // Roll back an update that never finished starting (see bootOk).
        if (active != 0 && prefs.getInt("okBuild", 0) != active) {
            int trials = prefs.getInt("trials", 0) + 1;
            if (trials > 1) {
                e.putInt("bad", active);
                deleteTree(dirFor(active));
                active = 0;
                trials = 0;
            }
            e.putInt("trials", trials);
        }
        if (prefs.getInt("apkRequiredCode", 0) <= apkCode) {
            e.remove("apkRequiredCode").remove("apkRequired");
        }
        e.putInt("active", active).apply();
        cleanup(active);

        activeBuild = active == 0 ? apkCode : active;
        if (!apkBusy.get()) state = restingState();
        return active == 0 ? null : dirFor(active);
    }

    /** The game started fine on the active files. */
    void bootOk() {
        int active = prefs.getInt("active", 0);
        if (active != 0) prefs.edit().putInt("okBuild", active).putInt("trials", 0).apply();
    }

    int activeBuild() {
        return activeBuild;
    }

    String state() {
        return state;
    }

    /** What to show when nothing is downloading. */
    private String restingState() {
        int ready = prefs.getInt("ready", 0);
        if (ready > activeBuild && validDir(ready)) {
            return json("game-ready", ready, versionName(ready), -1, null);
        }
        int required = prefs.getInt("apkRequiredCode", 0);
        if (required > apkCode) {
            return json("apk-required", required, prefs.getString("apkRequired", versionName(required)), -1, null);
        }
        return "{\"state\":\"idle\"}";
    }

    private void cleanup(int keep) {
        File[] files = gameDir().listFiles();
        if (files == null) return;
        for (File f : files) {
            if (keep != 0 && f.getName().equals(String.valueOf(keep))) continue;
            deleteTree(f);
        }
    }

    /* ---------------------------------------------------------- checks */

    long lastCheck() {
        return lastCheck;
    }

    void check() {
        if (!checking.compareAndSet(false, true)) return;
        lastCheck = System.currentTimeMillis();
        checks.execute(() -> {
            try {
                doCheck();
            } catch (Exception ignored) {
                // Offline or GitHub unreachable: try again later.
                if (!apkBusy.get() && state.contains("\"game-downloading\"")) publish(restingState());
            } finally {
                checking.set(false);
            }
        });
    }

    private void doCheck() throws Exception {
        byte[] manifestBytes = fetchBytes(BASE + "game.json", 64 * 1024);
        byte[] sig = fetchBytes(BASE + "game.sig", 4096);
        if (!verify(manifestBytes, sig)) return; // never trust an unsigned manifest
        JSONObject m = new JSONObject(new String(manifestBytes, StandardCharsets.UTF_8));
        int build = m.getInt("build");
        String version = m.getString("version");
        int minShell = m.getInt("minShell");

        if (minShell > SHELL_VERSION) {
            // This build needs a new APK.
            if (build > apkCode) {
                prefs.edit().putInt("apkRequiredCode", build).putString("apkRequired", version).apply();
                if (!apkBusy.get()) publish(restingState());
            }
            return;
        }
        if (prefs.getInt("apkRequiredCode", 0) != 0) {
            prefs.edit().remove("apkRequiredCode").remove("apkRequired").apply();
        }

        int have = Math.max(activeBuild, prefs.getInt("ready", 0));
        if (build <= have || build == prefs.getInt("bad", 0)) {
            if (!apkBusy.get()) publish(restingState());
            return;
        }

        long size = m.getLong("zipSize");
        String sha = m.getString("zipSha256").toLowerCase(Locale.ROOT);
        if (size <= 0 || size > MAX_ZIP) return;

        File root = gameDir();
        if (!root.isDirectory() && !root.mkdirs()) return;
        File zip = new File(root, build + ".zip");
        File tmp = new File(root, build + ".tmp");
        File dir = dirFor(build);
        deleteTree(tmp);
        try {
            publish(json("game-downloading", build, version, 0, null));
            fetchToFile(BASE + "game.zip", zip, MAX_ZIP, p -> publish(json("game-downloading", build, version, p, null)));
            if (zip.length() != size || !sha.equals(sha256(zip))) throw new IOException("checksum");
            unzip(zip, tmp);
            if (!new File(tmp, "index.html").isFile()) throw new IOException("incomplete");
            deleteTree(dir);
            if (!tmp.renameTo(dir)) throw new IOException("rename");
            synchronized (this) {
                int oldReady = prefs.getInt("ready", 0);
                prefs.edit().putInt("ready", build).apply();
                if (oldReady != 0 && oldReady != build && oldReady != prefs.getInt("active", 0)) {
                    deleteTree(dirFor(oldReady));
                }
            }
        } finally {
            if (zip.exists()) zip.delete();
            deleteTree(tmp);
        }
        if (!apkBusy.get()) publish(restingState());
    }

    /* ------------------------------------------------------------- APK */

    File apkFile() {
        return new File(new File(ctx.getCacheDir(), "apk"), APK_FILE);
    }

    void downloadApk() {
        if (!apkBusy.compareAndSet(false, true)) return;
        apkJobs.execute(() -> {
            String version = prefs.getString("apkRequired", null);
            int code = prefs.getInt("apkRequiredCode", 0);
            try {
                File apk = apkFile();
                File dir = apk.getParentFile();
                if (dir != null && !dir.isDirectory()) dir.mkdirs();
                File part = new File(dir, APK_FILE + ".part");
                publish(json("apk-downloading", code, version, 0, null));
                fetchToFile(BASE + APK_FILE, part, MAX_APK, p -> publish(json("apk-downloading", code, version, p, null)));
                if (apk.exists()) apk.delete();
                if (!part.renameTo(apk)) throw new IOException("Could not save the update.");
                String problem = checkApk(apk);
                if (problem != null) {
                    apk.delete();
                    throw new IOException(problem);
                }
                publish(json("apk-ready", code, version, 100, null));
                Listener l = listener;
                if (l != null) main.post(l::onApkReady);
            } catch (Exception e) {
                String msg = e.getMessage();
                if (msg == null || msg.length() > 80 || !msg.endsWith(".")) msg = "Download failed. Check your connection and try again.";
                publish(json("apk-failed", code, version, -1, msg));
            } finally {
                apkBusy.set(false);
            }
        });
    }

    /** Null if the downloaded APK is a newer Flappy Sky signed with our key. */
    @SuppressWarnings("deprecation")
    private String checkApk(File apk) {
        PackageManager pm = ctx.getPackageManager();
        PackageInfo info = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES);
        if (info == null) return "The download is damaged. Please try again.";
        if (!ctx.getPackageName().equals(info.packageName)) return "The download is not Flappy Sky.";
        if (info.versionCode <= apkCode) return "This version is already installed.";
        try {
            PackageInfo self = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
            Signature[] a = self.signatures;
            Signature[] b = info.signatures;
            // Some Android versions do not report an archive's signatures;
            // the installer still refuses a different key in that case.
            if (a != null && b != null && b.length > 0 && !Arrays.equals(a, b)) {
                return "The download is not signed by Flappy Sky.";
            }
        } catch (Exception ignored) {
            // fall through: the installer checks the signature too
        }
        return null;
    }

    void publishApkReady() {
        publish(json("apk-ready", prefs.getInt("apkRequiredCode", 0), prefs.getString("apkRequired", null), 100, null));
    }

    void publishApkPermission() {
        publish(json("apk-permission", prefs.getInt("apkRequiredCode", 0), prefs.getString("apkRequired", null), 100, null));
    }

    /* --------------------------------------------------------- helpers */

    private void publish(String json) {
        state = json;
        Listener l = listener;
        if (l != null) main.post(() -> l.onState(json));
    }

    static String versionName(int build) {
        return "1.2." + build;
    }

    private static String json(String state, int build, String version, int progress, String message) {
        try {
            JSONObject o = new JSONObject();
            o.put("state", state);
            if (build > 0) o.put("build", build);
            if (version != null) o.put("version", version);
            if (progress >= 0) o.put("progress", progress);
            if (message != null) o.put("message", message);
            return o.toString();
        } catch (Exception e) {
            return "{\"state\":\"" + state + "\"}";
        }
    }

    static boolean verify(byte[] data, byte[] sig) {
        try {
            PublicKey key = KeyFactory.getInstance("EC").generatePublic(
                    new X509EncodedKeySpec(Base64.decode(PUBLIC_KEY, Base64.DEFAULT)));
            java.security.Signature s = java.security.Signature.getInstance("SHA256withECDSA");
            s.initVerify(key);
            s.update(data);
            return s.verify(sig);
        } catch (Exception e) {
            return false;
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", "FlappySkyAndroid");
        c.setRequestProperty("Cache-Control", "no-cache");
        if (c.getResponseCode() != 200) {
            c.disconnect();
            throw new IOException("HTTP " + c.getResponseCode());
        }
        return c;
    }

    private static byte[] fetchBytes(String url, int max) throws IOException {
        HttpURLConnection c = open(url);
        try (InputStream in = new BufferedInputStream(c.getInputStream())) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > max) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    interface Progress {
        void on(int percent);
    }

    private static void fetchToFile(String url, File file, long max, Progress progress) throws IOException {
        HttpURLConnection c = open(url);
        long total = c.getContentLength();
        long done = 0;
        int lastPercent = -1;
        long lastReport = 0;
        try (InputStream in = new BufferedInputStream(c.getInputStream());
             OutputStream out = new FileOutputStream(file)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                done += n;
                if (done > max) throw new IOException("too large");
                if (total > 0) {
                    int percent = (int) (done * 100 / total);
                    long now = System.currentTimeMillis();
                    if (percent != lastPercent && (now - lastReport > 150 || percent == 100)) {
                        lastPercent = percent;
                        lastReport = now;
                        progress.on(percent);
                    }
                }
            }
        } catch (IOException e) {
            file.delete();
            throw e;
        } finally {
            c.disconnect();
        }
    }

    private static String sha256(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format(Locale.ROOT, "%02x", b));
        return sb.toString();
    }

    private static void unzip(File zip, File dest) throws IOException {
        if (!dest.mkdirs() && !dest.isDirectory()) throw new IOException("mkdir");
        String base = dest.getCanonicalPath() + File.separator;
        long total = 0;
        try (ZipInputStream in = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)))) {
            ZipEntry entry;
            byte[] buf = new byte[32768];
            while ((entry = in.getNextEntry()) != null) {
                String name = entry.getName();
                if (name.startsWith("/") || name.contains("..") || name.contains("\\")) throw new IOException("bad entry");
                File out = new File(dest, name);
                if (!out.getCanonicalPath().startsWith(base)) throw new IOException("bad entry");
                if (entry.isDirectory()) {
                    out.mkdirs();
                    continue;
                }
                File parent = out.getParentFile();
                if (parent != null && !parent.isDirectory()) parent.mkdirs();
                try (OutputStream o = new FileOutputStream(out)) {
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        total += n;
                        if (total > MAX_ZIP * 3) throw new IOException("too large");
                        o.write(buf, 0, n);
                    }
                }
            }
        }
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }
}
