package com.meyah.eldor;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** Full screen alarm shown over the lock screen. */
public class AlarmActivity extends Activity {
    private final BroadcastReceiver done = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) { finish(); }
    };

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        IntentFilter filter = new IntentFilter("com.meyah.eldor.ALARM_DONE");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(done, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(done, filter);
        show();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        show();
    }

    private void show() {
        JSONObject a;
        try { a = new JSONObject(getIntent().getStringExtra("alarm")); } catch (Exception e) { a = new JSONObject(); }
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(60, 60, 60, 60);
        box.setBackgroundColor(Color.rgb(13, 110, 110));
        box.addView(text("⏰", 72));
        box.addView(text(a.optString("title"), 28));
        box.addView(text(a.optString("body"), 20));
        box.addView(button("إيقاف", "stop"));
        box.addView(button("ذكّرني بعد 5 دقائق", "snooze"));
        setContentView(box);
    }

    private TextView text(String value, int size) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 20, 0, 20);
        return t;
    }

    private Button button(String label, String action) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(22);
        b.setMinHeight(200);
        b.setOnClickListener(v -> {
            startService(new Intent(this, AlarmService.class).setAction(action));
            finish();
        });
        b.setLayoutParams(new LinearLayout.LayoutParams(-1, -2));
        return b;
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(done);
        super.onDestroy();
    }
}
