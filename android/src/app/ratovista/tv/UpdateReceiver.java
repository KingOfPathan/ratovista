package app.ratovista.tv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;

/** Android's answer to an update: ask the person, or say how it went. After a success this app is already replaced. */
public class UpdateReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_SUCCESS) return;
        String state = status == PackageInstaller.STATUS_FAILURE_ABORTED ? "cancelled" : "failed";
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) { context.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); state = "confirm"; }
        }
        SharedPreferences prefs = context.getSharedPreferences("tv", Context.MODE_PRIVATE);
        String server = prefs.getString("server", ""), cookie = "ratetv=" + prefs.getString("key", ""), told = state;
        PendingResult wait = goAsync();
        new Thread(() -> { try { Updater.tell(server, cookie, told); } finally { wait.finish(); } }).start();
    }
}
