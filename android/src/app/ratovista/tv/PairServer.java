package app.ratovista.tv;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import org.json.JSONObject;

/** Waits for the PC to call with the code shown on the screen. Open only while the TV is not added. */
class PairServer extends Thread {
    interface Listener { void codeChanged(String code); void paired(String server, String key); }

    static final int PORT = 8099;
    private static final int MAX_TRIES = 5;
    private final Listener listener;
    private final ServerSocket socket = new ServerSocket();
    private String code;
    private int tries;

    PairServer(Listener listener) throws IOException {
        this.listener = listener;
        socket.setReuseAddress(true);
        socket.bind(new InetSocketAddress(PORT));
        newCode();
    }

    void close() { try { socket.close(); } catch (IOException ignored) { } }

    private void newCode() {
        code = String.format(java.util.Locale.ROOT, "%06d", new SecureRandom().nextInt(1000000));
        tries = 0;
        listener.codeChanged(code);
    }

    @Override public void run() {
        while (!socket.isClosed()) {
            try (Socket s = socket.accept()) {
                s.setSoTimeout(4000);
                if (answer(s)) return;
            } catch (Exception ignored) { /* a broken call must not end the waiting */ }
        }
    }

    private boolean answer(Socket s) throws Exception {
        String[] head = readHead(s.getInputStream()).split("\r\n");
        int length = 0;
        for (String line : head) {
            if (line.toLowerCase(java.util.Locale.ROOT).startsWith("content-length:")) length = Integer.parseInt(line.substring(15).trim());
        }
        if (!head[0].startsWith("POST /pair ") || length < 1 || length > 1000) { reply(s, "404 Not Found"); return false; }
        byte[] body = new byte[length];
        for (int n = 0; n < length; ) {
            int got = s.getInputStream().read(body, n, length - n);
            if (got < 0) return false;
            n += got;
        }
        JSONObject json = new JSONObject(new String(body, StandardCharsets.UTF_8));
        if (!code.equals(json.optString("code"))) {
            reply(s, "403 Forbidden");
            if (++tries >= MAX_TRIES) newCode();
            Thread.sleep(1000); // callers are served one by one, so this slows down all guessing
            return false;
        }
        String key = json.optString("key");
        int port = json.optInt("port");
        if (!key.matches("[A-Za-z0-9_-]{20,100}") || port < 1 || port > 65535) { reply(s, "400 Bad Request"); return false; }
        reply(s, "200 OK");
        // The caller is the server, so its address does not have to be typed or guessed.
        String server = "http://" + s.getInetAddress().getHostAddress() + ":" + port;
        close();
        listener.paired(server, key);
        return true;
    }

    private static String readHead(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int last4 = 0;
        while (out.size() < 8192) {
            int b = in.read();
            if (b < 0) break;
            out.write(b);
            last4 = (last4 << 8) | b;
            if (last4 == 0x0d0a0d0a) return out.toString("US-ASCII");
        }
        throw new IOException("No complete request");
    }

    private static void reply(Socket s, String status) throws IOException {
        s.getOutputStream().write(("HTTP/1.1 " + status + "\r\nContent-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}")
            .getBytes(StandardCharsets.US_ASCII));
        s.getOutputStream().flush();
    }
}
