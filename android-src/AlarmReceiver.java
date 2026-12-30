package com.meyah.eldor;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String alarm = i.getStringExtra("alarm");
        if (alarm == null) { // boot or app update: alarms were cleared, register them again
            Alarms.restore(c);
            return;
        }
        Intent s = new Intent(c, AlarmService.class).putExtra("alarm", alarm);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s);
        else c.startService(s);
    }
}
