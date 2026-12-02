package com.nimbus.musicplayer;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NimbusAudioPlugin.class);
        registerPlugin(AppleMusicCapacitorPlugin.class);
        super.onCreate(savedInstanceState);

        configureDarkSystemBars();
        unlockHighRefreshRateDisplay();

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setLayerType(View.LAYER_TYPE_HARDWARE, null);
            getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        unlockHighRefreshRateDisplay();
    }

    private void configureDarkSystemBars() {
        Window window = getWindow();
        if (window == null) return;

        WindowCompat.setDecorFitsSystemWindows(window, true);
        int obsidian = Color.parseColor("#08080a");
        window.setStatusBarColor(obsidian);
        window.setNavigationBarColor(obsidian);

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }
    }

    /**
     * Request highest available refresh rate (e.g. 90Hz / 120Hz / 144Hz) matching the active
     * physical resolution on Android 11+ (API 30+), with safe fallback on API 23+.
     */
    private void unlockHighRefreshRateDisplay() {
        Window window = getWindow();
        if (window == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;

        try {
            Display display = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display = getDisplay();
            }
            if (display == null) {
                WindowManager wm = getWindowManager();
                if (wm != null) {
                    display = wm.getDefaultDisplay();
                }
            }
            if (display == null) return;

            Display.Mode activeMode = display.getMode();
            Display.Mode[] supportedModes = display.getSupportedModes();
            if (activeMode == null || supportedModes == null) return;

            Display.Mode bestMode = activeMode;
            for (Display.Mode mode : supportedModes) {
                boolean sameResolution =
                    mode.getPhysicalWidth() == activeMode.getPhysicalWidth()
                        && mode.getPhysicalHeight() == activeMode.getPhysicalHeight();
                if (sameResolution && mode.getRefreshRate() > bestMode.getRefreshRate()) {
                    bestMode = mode;
                }
            }

            if (bestMode.getModeId() != activeMode.getModeId()) {
                WindowManager.LayoutParams params = window.getAttributes();
                params.preferredDisplayModeId = bestMode.getModeId();
                window.setAttributes(params);
            }
        } catch (Exception ignored) {
            // Safe no-op on OEM devices that lock display mode selection
        }
    }
}
