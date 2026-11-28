package com.nimbus.musicplayer;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayDeque;
import java.util.Locale;

/**
 * Native Android Storage Access Framework (SAF) audio file & folder picker,
 * MediaMetadataRetriever tag extraction, runtime audio permissions, and
 * MediaSession notification bridge.
 */
@CapacitorPlugin(
    name = "NimbusAudio",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "legacyStorage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class NimbusAudioPlugin extends Plugin {

    @Override
    public void load() {
        NimbusMediaPlaybackService.setMediaActionListener(action -> {
            JSObject payload = new JSObject();
            payload.put("action", action);
            notifyListeners("mediaAction", payload);
        });
    }

    @PluginMethod
    public void requestAudioPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (getPermissionState("audio") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("audio", call, "audioPermissionCallback");
        } else {
            if (getPermissionState("legacyStorage") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("legacyStorage", call, "audioPermissionCallback");
        }
    }

    @PermissionCallback
    private void audioPermissionCallback(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? "audio" : "legacyStorage";
        boolean granted = getPermissionState(alias) == PermissionState.GRANTED
            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_MEDIA_AUDIO)
                    == PackageManager.PERMISSION_GRANTED);

        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickLocalAudioFiles(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("audio/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "handleFilesPicked");
    }

    @ActivityCallback
    private void handleFilesPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSArray filesArray = new JSArray();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            Intent data = result.getData();
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri uri = clip.getItemAt(i).getUri();
                    if (uri != null) {
                        persistReadPermission(uri, data.getFlags());
                        filesArray.put(inspectAudioUri(uri));
                    }
                }
            } else if (data.getData() != null) {
                Uri uri = data.getData();
                persistReadPermission(uri, data.getFlags());
                filesArray.put(inspectAudioUri(uri));
            }
        }
        JSObject ret = new JSObject();
        ret.put("files", filesArray);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickMusicFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "handleFolderPicked");
    }

    @ActivityCallback
    private void handleFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSArray filesArray = new JSArray();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null && result.getData().getData() != null) {
            Uri treeUri = result.getData().getData();
            persistReadPermission(treeUri, result.getData().getFlags());
            scanDocumentTree(treeUri, filesArray, 250);
        }
        JSObject ret = new JSObject();
        ret.put("files", filesArray);
        call.resolve(ret);
    }

    @PluginMethod
    public void updatePlaybackNotification(PluginCall call) {
        String title = call.getString("title", "Nimbus Music Player");
        String artist = call.getString("artist", "Nimbus");
        String album = call.getString("album", "");
        boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));

        Intent serviceIntent = new Intent(getContext(), NimbusMediaPlaybackService.class);
        serviceIntent.putExtra(NimbusMediaPlaybackService.EXTRA_TITLE, title);
        serviceIntent.putExtra(NimbusMediaPlaybackService.EXTRA_ARTIST, artist);
        serviceIntent.putExtra(NimbusMediaPlaybackService.EXTRA_ALBUM, album);
        serviceIntent.putExtra(NimbusMediaPlaybackService.EXTRA_IS_PLAYING, isPlaying);

        ContextCompat.startForegroundService(getContext(), serviceIntent);
        call.resolve();
    }

    private void persistReadPermission(Uri uri, int flags) {
        try {
            int takeFlags = flags & Intent.FLAG_GRANT_READ_URI_PERMISSION;
            if (takeFlags == 0) takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION;
            getContext().getContentResolver().takePersistableUriPermission(uri, takeFlags);
        } catch (SecurityException ignored) {
        }
    }

    private boolean isAudioFileName(@androidx.annotation.Nullable String name, @androidx.annotation.Nullable String mime) {
        if (mime != null && mime.startsWith("audio/")) return true;
        if (name == null) return false;
        String lower = name.toLowerCase(Locale.ROOT);
        return lower.endsWith(".mp3")
            || lower.endsWith(".flac")
            || lower.endsWith(".m4a")
            || lower.endsWith(".wav")
            || lower.endsWith(".ogg")
            || lower.endsWith(".aac")
            || lower.endsWith(".opus");
    }

    private void scanDocumentTree(Uri treeUri, JSArray out, int maxCount) {
        ContentResolver resolver = getContext().getContentResolver();
        String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
        ArrayDeque<String> queue = new ArrayDeque<>();
        queue.add(rootDocId);

        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE
        };

        while (!queue.isEmpty() && out.length() < maxCount) {
            String docId = queue.poll();
            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
            try (Cursor c = resolver.query(childrenUri, projection, null, null, null)) {
                if (c == null) continue;
                while (c.moveToNext() && out.length() < maxCount) {
                    String childId = c.getString(0);
                    String childName = c.getString(1);
                    String childMime = c.getString(2);
                    long childSize = c.isNull(3) ? 0L : c.getLong(3);

                    if (DocumentsContract.Document.MIME_TYPE_DIR.equals(childMime)) {
                        queue.add(childId);
                    } else if (isAudioFileName(childName, childMime)) {
                        Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId);
                        out.put(inspectAudioUri(fileUri, childName, childSize, childMime));
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }

    private JSObject inspectAudioUri(Uri uri) {
        ContentResolver resolver = getContext().getContentResolver();
        String displayName = uri.getLastPathSegment();
        long size = 0L;
        try (Cursor c = resolver.query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                int sizeIdx = c.getColumnIndex(OpenableColumns.SIZE);
                if (nameIdx >= 0) displayName = c.getString(nameIdx);
                if (sizeIdx >= 0 && !c.isNull(sizeIdx)) size = c.getLong(sizeIdx);
            }
        } catch (Exception ignored) {
        }
        String mimeType = resolver.getType(uri);
        return inspectAudioUri(uri, displayName, size, mimeType);
    }

    private JSObject inspectAudioUri(Uri uri, String displayName, long size, String mimeType) {
        JSObject obj = new JSObject();
        obj.put("name", displayName != null ? displayName : "Local Track");
        obj.put("uri", uri.toString());
        obj.put("size", size);
        if (mimeType != null) obj.put("mimeType", mimeType);

        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(getContext(), uri);
            String title = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            String artist = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            String album = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
            String durationStr = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);

            if (title != null && !title.trim().isEmpty()) obj.put("title", title.trim());
            if (artist != null && !artist.trim().isEmpty()) obj.put("artist", artist.trim());
            if (album != null && !album.trim().isEmpty()) obj.put("album", album.trim());
            if (durationStr != null) {
                try {
                    obj.put("durationMs", Long.parseLong(durationStr.trim()));
                } catch (NumberFormatException ignored) {
                }
            }
        } catch (Exception ignored) {
        } finally {
            try {
                retriever.release();
            } catch (Exception ignored) {
            }
        }
        return obj;
    }
}
