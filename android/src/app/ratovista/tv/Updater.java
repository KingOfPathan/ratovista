package app.ratovista.tv;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Fetches the app from our own server and hands it to Android, which only accepts it with the signature of the installed one. */
class Updater {
    /** Runs on its own thread. The portal is told about each step. */
    static void run(Context context, String server, String cookie) {
        File file = new File(context.getCacheDir(), "update.apk");
        try {
            tell(server, cookie, "download");
            download(server + "/app.apk", cookie, file);
            PackageInfo next = context.getPackageManager().getPackageArchiveInfo(file.getPath(), 0);
            PackageInfo now = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            if (next == null || !next.packageName.equals(now.packageName) || next.versionCode <= now.versionCode) throw new IOException("Not a newer version of this app");
            install(context, file);
        } catch (Exception e) {
            android.util.Log.w("Ratovista", "Update failed", e);
            tell(server, cookie, "failed");
        } finally { file.delete(); }
    }

    private static void install(Context context, File file) throws IOException {
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        params.setSize(file.length());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED); // older ones always ask
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(file); OutputStream out = session.openWrite("app", 0, file.length())) {
                copy(in, out);
                session.fsync(out);
            }
            Intent answer = new Intent(context, UpdateReceiver.class);
            // Android writes its answer into this, so it has to stay changeable.
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(context, id, answer, flags).getIntentSender());
        } catch (IOException | RuntimeException e) {
            try { installer.abandonSession(id); } catch (RuntimeException ignored) { }
            throw e;
        }
    }

    private static void download(String url, String cookie, File file) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(5000); c.setReadTimeout(20000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("Cookie", cookie);
            if (c.getResponseCode() != 200) throw new IOException("Answer " + c.getResponseCode());
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(file)) { copy(in, out); }
        } finally { c.disconnect(); }
    }

    static void tell(String server, String cookie, String state) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(server + "/api/tv/update").openConnection();
            try {
                c.setConnectTimeout(4000); c.setReadTimeout(4000);
                c.setRequestMethod("POST"); c.setDoOutput(true);
                c.setRequestProperty("Cookie", cookie);
                c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = c.getOutputStream()) { out.write(("{\"state\":\"" + state + "\"}").getBytes(StandardCharsets.UTF_8)); }
                c.getResponseCode();
            } finally { c.disconnect(); }
        } catch (IOException ignored) { /* the portal then keeps showing the step before */ }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
    }
}
