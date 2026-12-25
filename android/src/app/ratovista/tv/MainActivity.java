package app.ratovista.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.File;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;

/** Shows the pairing code until a server has added this TV, and that server's screen from then on. */
public class MainActivity extends Activity implements PairServer.Listener {
    static final String VPN = "This TV uses a VPN. In the VPN app, allow devices on the local network, or leave this app out of the VPN.";
    private final Handler main = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private PairServer pairing;
    private TextView address, codeText, vpnText;
    private WebView web;
    private boolean askedToAllow;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences("tv", MODE_PRIVATE);
        if (prefs.contains("key")) showBoard(); else showPairing();
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (pairing != null) pairing.close();
        dropWeb();
        super.onDestroy();
    }

    // --- Not added yet

    private void showPairing() {
        dropWeb();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.rgb(13, 92, 77));
        text(box, 26, "Add this TV on the PC: open TVs, then type this address and code");
        address = text(box, 44, "");
        codeText = text(box, 72, "");
        text(box, 14, "Android " + Build.VERSION.RELEASE + "   Web engine " + engine() + "   " + Build.MODEL);
        vpnText = text(box, 18, "");
        setContentView(box);
        startPairing();
        refreshAddress();
        askToOpenAlone();
    }

    /** Needed to open after a power cut and after an update (R-06). The install command of the PC sets it, a download by hand does not. */
    private void askToOpenAlone() {
        if (Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(this)) return;
        new AlertDialog.Builder(this).setTitle("Open by itself")
            .setMessage("To come back by itself after a power cut or an update, this app needs the setting \"Display over other apps\". Open the setting, switch on " + label() + ", then press Back.")
            .setPositiveButton("Open the setting", (d, w) -> {
                try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
                catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
            }).setNegativeButton("Not now", null).show();
    }

    private void startPairing() {
        if (pairing != null) pairing.close();
        try {
            pairing = new PairServer(this);
            pairing.start();
        } catch (IOException e) {
            codeText.setText("One moment");
            main.postDelayed(() -> { if (!prefs.contains("key")) startPairing(); }, 5000);
        }
    }

    private void refreshAddress() {
        if (prefs.contains("key")) return;
        address.setText(localAddress());
        vpnText.setText(vpn() ? VPN : "");
        main.postDelayed(this::refreshAddress, 5000);
    }

    @Override public void codeChanged(String code) {
        main.post(() -> codeText.setText(code.substring(0, 3) + " " + code.substring(3)));
    }

    @Override public void paired(String server, String key) {
        prefs.edit().putString("server", server).putString("key", key).commit();
        main.post(this::showBoard);
    }

    private void forget() {
        prefs.edit().clear().commit();
        main.removeCallbacksAndMessages(null); // nothing planned earlier may bring the board back
        dropWeb();
        new Files(cache(), "", "", null, null).clear();
        WebStorage.getInstance().deleteAllData();
        CookieManager.getInstance().removeAllCookies(null);
        showPairing();
    }

    // --- Added

    private void showBoard() {
        if (!prefs.contains("key")) return;
        main.removeCallbacksAndMessages(null);
        dropWeb();
        String server = prefs.getString("server", ""), cookie = "ratetv=" + prefs.getString("key", "");
        Files files = new Files(cache(), server, cookie, () -> main.post(this::tryAgainSoon), this::vpn);
        Uri home = Uri.parse(server);

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100); // the large text setting of the TV must not break the table
        s.setUserAgentString(s.getUserAgentString() + " RatovistaTV/" + version());
        CookieManager.getInstance().setCookie(server, cookie + "; Path=/; HttpOnly; SameSite=Strict");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String path = u.getPath();
                boolean ours = home.getAuthority().equals(u.getAuthority()) && path != null;
                return ours && r.getMethod().equals("GET") && !path.startsWith("/api/") ? files.get(path) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if ("ratovista".equals(r.getUrl().getScheme())) {
                    if ("unpaired".equals(r.getUrl().getHost())) main.post(MainActivity.this::forget);
                    if ("update".equals(r.getUrl().getHost())) main.post(MainActivity.this::update);
                    return true;
                }
                return !home.getAuthority().equals(r.getUrl().getAuthority()); // never leaves our server
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                main.postDelayed(MainActivity.this::showBoard, 1000); // short of memory or crashed: start the page again
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(server + "/tv");
    }

    // --- Updating, when the portal asks for it

    private void update() {
        if (!prefs.contains("key")) return;
        if (getPackageManager().canRequestPackageInstalls()) {
            String server = prefs.getString("server", ""), cookie = "ratetv=" + prefs.getString("key", "");
            new Thread(() -> Updater.run(getApplicationContext(), server, cookie)).start();
            return;
        }
        tell("allow");
        new AlertDialog.Builder(this).setTitle("Update of " + label())
            .setMessage("Android asks once whether this app may install its own updates. Open the setting, switch on " + label() + ", then press Back.")
            .setPositiveButton("Open the setting", (d, w) -> {
                askedToAllow = true;
                try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
                catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
            })
            .setNegativeButton("Not now", (d, w) -> tell("cancelled")).setOnCancelListener(d -> tell("cancelled")).show();
    }
    private void tell(String state) {
        String server = prefs.getString("server", ""), cookie = "ratetv=" + prefs.getString("key", "");
        new Thread(() -> Updater.tell(server, cookie, state)).start();
    }
    @Override protected void onResume() {
        super.onResume();
        if (!askedToAllow) return;
        askedToAllow = false;
        if (getPackageManager().canRequestPackageInstalls()) update(); else tell("cancelled");
    }

    private final Runnable again = this::showBoard;
    private void tryAgainSoon() { main.removeCallbacks(again); main.postDelayed(again, 6000); }

    private void dropWeb() {
        if (web == null) return;
        if (web.getParent() != null) ((android.view.ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        web = null;
    }

    @Override public void onBackPressed() {
        String[] choices = prefs.contains("key") ? new String[] { "Keep showing", "Close the app", "Disconnect from the server" }
            : new String[] { "Keep waiting", "Close the app" };
        new AlertDialog.Builder(this).setItems(choices, (d, which) -> {
            if (which == 1) finish();
            if (which == 2) forget();
        }).show();
    }

    // --- Small helpers

    private File cache() { return new File(getFilesDir(), "pages"); }

    private TextView text(LinearLayout box, int size, String value) {
        TextView t = new TextView(this);
        t.setTextSize(size); t.setTextColor(Color.WHITE); t.setGravity(Gravity.CENTER); t.setPadding(20, 14, 20, 14); t.setText(value);
        box.addView(t);
        return t;
    }

    private String label() { return getApplicationInfo().loadLabel(getPackageManager()).toString(); }
    private String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (android.content.pm.PackageManager.NameNotFoundException e) { return "0"; }
    }

    /** Android lets no app go around a VPN unless the VPN allows it (R-25), so all we can do is say so. */
    private boolean vpn() {
        ConnectivityManager m = getSystemService(ConnectivityManager.class);
        for (Network n : m.getAllNetworks()) {
            NetworkCapabilities c = m.getNetworkCapabilities(n);
            if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return true;
        }
        return false;
    }

    private static String engine() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        return p == null ? "unknown" : p.versionName;
    }

    private static String localAddress() {
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback() || n.isPointToPoint()) continue; // a VPN has an address too, but the PC cannot call it
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception ignored) { }
        return "No network yet";
    }
}
