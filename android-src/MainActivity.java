package com.meyah.eldor;

import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(AlarmPlugin.class);
        super.onCreate(state);
        keepClearOfSystemBars();
    }

    /** Android 15+ draws apps under the status bar: start the page below it instead. */
    private void keepClearOfSystemBars() {
        if (Build.VERSION.SDK_INT < 35) return; // older versions already do this
        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(Color.rgb(13, 110, 110)); // behind the white status bar icons
        content.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        content.requestApplyInsets();
    }
}
