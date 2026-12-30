package com.meyah.eldor;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Vibrator;
import android.provider.Settings;
import java.io.File;
import org.json.JSONObject;

/** Rings for 30 seconds, then again every 5 minutes until stopped (12 repeats at most). */
public class AlarmService extends Service {
    private MediaPlayer player;
    private String alarm = "{}";
    private boolean ringing;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        String action = i == null ? "stop" : i.getAction();
        if ("cancel".equals(action)) { // "stop" pressed while waiting for the next ring
            cancelRepeat(i.getStringExtra("alarm"));
            if (!ringing) stopSelf();
            return START_NOT_STICKY;
        }
        if ("stop".equals(action) || "snooze".equals(action)) {
            if ("snooze".equals(action) && ringing) snooze();
            ringing = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ringing) snooze(); // another lesson's alarm arrived: keep the current one for later
        ringing = true;
        alarm = i.getStringExtra("alarm");
        JSONObject a = parse();
        startForeground(1, notification(a));
        silence();
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(repeatId(a));
        if (a.optBoolean("sound", true)) ring(a.optString("tone", "chime"));
        if (a.optBoolean("vibrate", true)) ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(new long[]{0, 800, 600}, 0);
        if (Settings.canDrawOverlays(this)) startActivity(screen().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(() -> { // nobody pressed anything
            snooze();
            ringing = false;
            stopSelf();
        }, 30000);
        return START_NOT_STICKY;
    }

    private JSONObject parse() {
        try { return new JSONObject(alarm); } catch (Exception e) { return new JSONObject(); }
    }

    private void ring(String tone) {
        File custom = new File(getFilesDir(), "custom_tone");
        if ("custom".equals(tone) && custom.exists() && play(Uri.fromFile(custom))) return;
        String name = "custom".equals(tone) ? "chime" : tone;
        play(Uri.parse("android.resource://" + getPackageName() + "/raw/tone_" + name));
    }

    private boolean play(Uri uri) {
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            player.setDataSource(this, uri);
            player.setLooping(true);
            player.prepare();
            player.start();
            return true;
        } catch (Exception e) {
            android.util.Log.e("Meyah", "alarm sound", e);
            silence();
            return false;
        }
    }

    private void silence() {
        if (player != null) { player.release(); player = null; }
        ((Vibrator) getSystemService(VIBRATOR_SERVICE)).cancel();
    }

    private static int repeatId(JSONObject a) {
        int id = a.optInt("id");
        return id >= Alarms.SNOOZE_ID && id != Alarms.TEST_ID ? id : Alarms.SNOOZE_ID + id % 1000;
    }

    private void snooze() {
        JSONObject a = parse();
        int count = a.optInt("repeat") + 1;
        if (count > 12) return;
        try {
            int id = repeatId(a);
            a.put("id", id).put("repeat", count).put("at", System.currentTimeMillis() + 300000);
            Alarms.set(this, a);
            waiting(a, id);
        } catch (Exception e) {
            android.util.Log.e("Meyah", "snooze", e);
        }
    }

    /** Quiet notification between rings, so the repeat can be stopped. */
    @SuppressWarnings("deprecation")
    private void waiting(JSONObject a, int id) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel("alarm_wait", "انتظار المنبه", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "alarm_wait");
        } else {
            b = new Notification.Builder(this);
        }
        PendingIntent stop = PendingIntent.getService(this, id,
            new Intent(this, AlarmService.class).setAction("cancel").putExtra("alarm", a.toString()),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(id, b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(a.optString("title"))
            .setContentText("سيرن مرة أخرى بعد 5 دقائق")
            .addAction(new Notification.Action.Builder(null, "إيقاف", stop).build())
            .build());
    }

    private void cancelRepeat(String json) {
        try {
            int id = new JSONObject(json).optInt("id");
            ((AlarmManager) getSystemService(ALARM_SERVICE)).cancel(Alarms.intent(this, id, null));
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(id);
        } catch (Exception e) {
            android.util.Log.e("Meyah", "cancel", e);
        }
    }

    private Intent screen() {
        return new Intent(this, AlarmActivity.class).putExtra("alarm", alarm);
    }

    private PendingIntent action(String name, int code) {
        return PendingIntent.getService(this, code, new Intent(this, AlarmService.class).setAction(name), PendingIntent.FLAG_IMMUTABLE);
    }

    @SuppressWarnings("deprecation")
    private Notification notification(JSONObject a) {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("alarm", "منبه المياه", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // the service plays the sound itself
            getSystemService(NotificationManager.class).createNotificationChannel(ch);
            b = new Notification.Builder(this, "alarm");
        } else {
            b = new Notification.Builder(this).setPriority(Notification.PRIORITY_MAX);
        }
        PendingIntent full = PendingIntent.getActivity(this, 1, screen(), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(a.optString("title"))
            .setContentText(a.optString("body"))
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setContentIntent(full)
            .setFullScreenIntent(full, true)
            .addAction(new Notification.Action.Builder(null, "إيقاف", action("stop", 2)).build())
            .addAction(new Notification.Action.Builder(null, "بعد 5 دقائق", action("snooze", 3)).build())
            .build();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        silence();
        sendBroadcast(new Intent("com.meyah.eldor.ALARM_DONE").setPackage(getPackageName()));
        super.onDestroy();
    }
}
