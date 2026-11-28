package com.nimbus.musicplayer;

import android.app.Activity;
import android.content.Intent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.Method;

/**
 * Native Capacitor bridge for the official Apple MusicKit for Android AAR SDK.
 * Place licensed Apple AARs (`musickitauth-release.aar` and `mediaplayback-release.aar`)
 * into `frontend/android/app/libs/` to enable native DRM Apple Music playback on Android.
 * Uses reflection so Android builds succeed even when proprietary Apple AARs are absent.
 */
@CapacitorPlugin(name = "AppleMusic")
public class AppleMusicCapacitorPlugin extends Plugin {

    private static final String AUTH_FACTORY = "com.apple.android.sdk.authentication.AuthenticationFactory";
    private static final String AUTH_MANAGER = "com.apple.android.sdk.authentication.AuthenticationManager";
    private static final String PLAYER_FACTORY = "com.apple.android.music.playback.controller.MediaPlayerControllerFactory";

    private Object authManagerInstance = null;
    private Object playerController = null;
    private String developerToken = null;
    private String musicUserToken = null;

    private boolean hasAppleSdk() {
        try {
            Class.forName(AUTH_FACTORY);
            Class.forName(PLAYER_FACTORY);
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        boolean available = hasAppleSdk();
        ret.put("available", available);
        if (!available) {
            ret.put(
                "reason",
                "Apple MusicKit Android AAR libraries not found in frontend/android/app/libs/. "
                    + "Using Web MusicKit JS v3 on browser or install Apple AARs for native Android playback."
            );
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        if (!hasAppleSdk()) {
            call.reject("Apple MusicKit Android AAR libraries are not installed in app/libs/.");
            return;
        }
        String token = call.getString("developerToken");
        if (token == null || token.trim().isEmpty()) {
            call.reject("Missing developerToken.");
            return;
        }
        this.developerToken = token.trim();
        try {
            Class<?> factoryClass = Class.forName(AUTH_FACTORY);
            Method createMethod = factoryClass.getMethod("createAuthenticationManager", android.content.Context.class);
            this.authManagerInstance = createMethod.invoke(null, getContext());
            JSObject ret = new JSObject();
            ret.put("configured", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to initialize Apple AuthenticationManager: " + e.getMessage());
        }
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        if (!hasAppleSdk() || authManagerInstance == null || developerToken == null) {
            call.reject("Apple MusicKit native SDK not configured.");
            return;
        }
        try {
            Class<?> managerClass = Class.forName(AUTH_MANAGER);
            Method createIntent = managerClass.getMethod("createIntentBuilder", String.class);
            Object builder = createIntent.invoke(authManagerInstance, developerToken);
            Method build = builder.getClass().getMethod("build");
            Intent authIntent = (Intent) build.invoke(builder);
            startActivityForResult(call, authIntent, "handleAuthResult");
        } catch (Exception e) {
            call.reject("Apple Music sign-in flow failed: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void handleAuthResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || authManagerInstance == null) {
            call.reject("Apple Music authorization was cancelled.");
            return;
        }
        try {
            Class<?> managerClass = Class.forName(AUTH_MANAGER);
            Method handleMethod = managerClass.getMethod("handleTokenResult", Intent.class);
            Object tokenResult = handleMethod.invoke(authManagerInstance, result.getData());
            Method isError = tokenResult.getClass().getMethod("isError");
            if (Boolean.TRUE.equals(isError.invoke(tokenResult))) {
                call.reject("Apple Music token error returned.");
                return;
            }
            Method getUserToken = tokenResult.getClass().getMethod("getMusicUserToken");
            Object userTok = getUserToken.invoke(tokenResult);
            this.musicUserToken = userTok != null ? userTok.toString() : null;

            JSObject ret = new JSObject();
            ret.put("authorized", this.musicUserToken != null && !this.musicUserToken.isEmpty());
            ret.put("hasSubscription", this.musicUserToken != null && !this.musicUserToken.isEmpty());
            ret.put("storefront", "us");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed parsing Apple Music token result: " + e.getMessage());
        }
    }

    @PluginMethod
    public void unauthorize(PluginCall call) {
        this.musicUserToken = null;
        if (playerController != null) {
            try {
                playerController.getClass().getMethod("stop").invoke(playerController);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void playTrack(PluginCall call) {
        if (!hasAppleSdk()) {
            call.reject("Apple MusicKit Android AAR libraries are not installed in app/libs/.");
            return;
        }
        if (developerToken == null || musicUserToken == null) {
            call.reject("Authorize Apple Music before starting native DRM playback.");
            return;
        }
        String trackId = call.getString("trackId");
        if (trackId == null || trackId.trim().isEmpty()) {
            call.reject("Missing Apple Music catalog trackId.");
            return;
        }

        try {
            if (playerController == null) {
                Class<?> tokenProviderCls = Class.forName("com.apple.android.sdk.authentication.TokenProvider");
                Object tokenProvider = java.lang.reflect.Proxy.newProxyInstance(
                    tokenProviderCls.getClassLoader(),
                    new Class<?>[] { tokenProviderCls },
                    (proxy, method, args) -> {
                        if ("getDeveloperToken".equals(method.getName())) return developerToken;
                        if ("getUserToken".equals(method.getName())) return musicUserToken;
                        return null;
                    }
                );
                Class<?> pfCls = Class.forName(PLAYER_FACTORY);
                Method createLocal = pfCls.getMethod("createLocalController", android.content.Context.class, tokenProviderCls);
                playerController = createLocal.invoke(null, getContext(), tokenProvider);
            }

            Class<?> queueBuilderCls = Class.forName(
                "com.apple.android.music.playback.queue.CatalogPlaybackQueueItemProvider$Builder"
            );
            Object builder = queueBuilderCls.getDeclaredConstructor().newInstance();
            Class<?> itemTypeCls = Class.forName("com.apple.android.music.playback.model.MediaItemType");
            @SuppressWarnings({ "unchecked", "rawtypes" })
            Object songType = Enum.valueOf((Class<Enum>) itemTypeCls, "SONG");
            queueBuilderCls.getMethod("items", itemTypeCls, String[].class)
                .invoke(builder, songType, new String[] { trackId.trim() });
            Object queueProvider = queueBuilderCls.getMethod("build").invoke(builder);

            Class<?> providerIf = Class.forName("com.apple.android.music.playback.queue.PlaybackQueueItemProvider");
            playerController.getClass().getMethod("prepare", providerIf, boolean.class)
                .invoke(playerController, queueProvider, true);
            call.resolve();
        } catch (Exception e) {
            call.reject("Native MusicKit playback error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        invokePlayerMethod("pause");
        call.resolve();
    }

    @PluginMethod
    public void resume(PluginCall call) {
        invokePlayerMethod("play");
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        invokePlayerMethod("stop");
        call.resolve();
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        double seconds = call.getDouble("seconds", 0.0);
        if (playerController != null) {
            try {
                playerController.getClass().getMethod("seekToPosition", long.class)
                    .invoke(playerController, Math.round(seconds * 1000.0));
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void getPlaybackState(PluginCall call) {
        JSObject ret = new JSObject();
        long currentMs = 0L;
        long durationMs = 0L;
        boolean playing = false;

        if (playerController != null) {
            try {
                Object cur = playerController.getClass().getMethod("getCurrentPosition").invoke(playerController);
                Object dur = playerController.getClass().getMethod("getDuration").invoke(playerController);
                Object state = playerController.getClass().getMethod("getPlaybackState").invoke(playerController);
                if (cur instanceof Number) currentMs = ((Number) cur).longValue();
                if (dur instanceof Number) durationMs = ((Number) dur).longValue();
                playing = state != null && state.toString().contains("PLAYING");
            } catch (Exception ignored) {
            }
        }

        ret.put("isPlaying", playing);
        ret.put("currentTime", currentMs / 1000.0);
        ret.put("duration", durationMs / 1000.0);
        call.resolve(ret);
    }

    private void invokePlayerMethod(String name) {
        if (playerController == null) return;
        try {
            playerController.getClass().getMethod(name).invoke(playerController);
        } catch (Exception ignored) {
        }
    }
}
