package com.meyah.eldor;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "Alarm")
public class AlarmPlugin extends Plugin {
    @PluginMethod
    public void sync(PluginCall call) {
        JSONArray list = call.getArray("alarms");
        if (list == null) { call.reject("alarms missing"); return; }
        Alarms.replace(getContext(), list);
        call.resolve();
    }

    @PluginMethod
    public void test(PluginCall call) {
        try {
            Alarms.set(getContext(), new JSONObject().put("id", Alarms.TEST_ID).put("at", System.currentTimeMillis() + 60000)
                .put("title", "تجربة منبه مياه الدور").put("body", "المنبه يعمل").put("tone", call.getString("tone")));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        boolean full = Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
        call.resolve(new JSObject().put("fullScreen", full).put("overlay", Settings.canDrawOverlays(c)));
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String action = "fullScreen".equals(call.getString("kind")) && Build.VERSION.SDK_INT >= 34
            ? Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT : Settings.ACTION_MANAGE_OVERLAY_PERMISSION;
        getContext().startActivity(new Intent(action, Uri.parse("package:" + getContext().getPackageName()))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
    }
}
