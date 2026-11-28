package com.nimbus.musicplayer;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NimbusAudioPlugin.class);
        registerPlugin(AppleMusicCapacitorPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
