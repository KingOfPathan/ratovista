package app.ratovista.tv;

import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.function.BooleanSupplier;

/** Page files and pictures: from the server when it answers, otherwise the last copy. This is what makes a start without the server work. */
class Files {
    private static final String WAITING = "<meta http-equiv=refresh content=5><body style='background:#000;color:#fff;font:28px sans-serif;"
        + "text-align:center;padding-top:20%'>Connecting to the server";
    private final File dir;
    private final String server, cookie;
    private final Runnable incomplete;
    private final BooleanSupplier vpn;
    private volatile long awayUntil;

    /** incomplete is called when a part of the page itself is missing, because the page cannot recover from that alone. */
    Files(File dir, String server, String cookie, Runnable incomplete, BooleanSupplier vpn) {
        this.vpn = vpn;
        this.incomplete = incomplete;
        this.dir = dir; this.server = server; this.cookie = cookie;
        dir.mkdirs();
    }

    WebResourceResponse get(String path) {
        File kept = new File(dir, path.replaceAll("[^A-Za-z0-9.]", "_"));
        byte[] data = null;
        // After one failure the copies are used straight away for a while, so the screen is not held up file by file.
        if (System.currentTimeMillis() > awayUntil) {
            try {
                data = download(path);
                if (data != null) save(kept, data);
            } catch (IOException e) { awayUntil = System.currentTimeMillis() + 15000; }
        }
        if (data == null && kept.exists()) {
            try (InputStream in = new FileInputStream(kept)) { data = all(in); } catch (IOException ignored) { }
        }
        if (data == null && path.equals("/tv")) data = (WAITING + (vpn.getAsBoolean() ? "<p>" + MainActivity.VPN : "")).getBytes(StandardCharsets.UTF_8);
        if (data == null && (path.endsWith(".js") || path.endsWith(".css"))) incomplete.run();
        if (data == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        return new WebResourceResponse(type(path, data), "utf-8", new ByteArrayInputStream(data));
    }

    private byte[] download(String path) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(server + path).openConnection();
        try {
            c.setConnectTimeout(4000); c.setReadTimeout(8000);
            c.setUseCaches(false); c.setInstanceFollowRedirects(false);
            c.setRequestProperty("Cookie", cookie);
            if (c.getResponseCode() != 200) return null;
            try (InputStream in = c.getInputStream()) { return all(in); }
        } finally { c.disconnect(); }
    }

    /** Written beside the old copy and then swapped, so a power cut cannot leave half a file. */
    private void save(File kept, byte[] data) {
        File part = new File(dir, kept.getName() + "." + Thread.currentThread().getId() + ".part");
        try (FileOutputStream out = new FileOutputStream(part)) { out.write(data); out.getFD().sync(); }
        catch (IOException e) { part.delete(); return; }
        if (!part.renameTo(kept)) part.delete();
    }

    void clear() { File[] all = dir.listFiles(); if (all != null) for (File f : all) f.delete(); }

    private static byte[] all(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
        return out.toByteArray();
    }

    private static String type(String path, byte[] data) {
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.startsWith("/media/")) return data.length > 2 && data[0] == (byte) 0xff && data[1] == (byte) 0xd8 ? "image/jpeg" : "image/png";
        return "text/html";
    }
}
