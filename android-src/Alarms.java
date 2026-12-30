package com.meyah.eldor;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

/** Keeps the alarm list and registers it with the system alarm clock. */
public class Alarms {
    static final int TEST_ID = 999999;
    static final int SNOOZE_ID = 900000;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("meyah_alarms", Context.MODE_PRIVATE);
    }

    static PendingIntent intent(Context c, int id, JSONObject a) {
        Intent i = new Intent(c, AlarmReceiver.class);
        if (a != null) i.putExtra("alarm", a.toString());
        return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void set(Context c, JSONObject a) {
        long at = a.optLong("at");
        if (at <= System.currentTimeMillis()) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open), intent(c, a.optInt("id"), a));
    }

    static JSONArray stored(Context c) {
        try {
            return new JSONArray(prefs(c).getString("list", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static void replace(Context c, JSONArray list) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        JSONArray old = stored(c);
        for (int i = 0; i < old.length(); i++) am.cancel(intent(c, old.optJSONObject(i).optInt("id"), null));
        prefs(c).edit().putString("list", list.toString()).apply();
        restore(c);
    }

    static void restore(Context c) {
        JSONArray list = stored(c);
        for (int i = 0; i < list.length(); i++) set(c, list.optJSONObject(i));
    }
}
