package com.niggun.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Android's media player surface for Niggun: the notification (compact row
 * with previous / play-pause / next, expanded with album art, details and a
 * seek bar), lock-screen and Bluetooth controls. While music plays it runs as a
 * foreground service, which keeps the app alive in the background so the next
 * song starts by itself. The audio itself plays in the app's page.
 */
public class PlaybackService extends Service {
    static final String CHANNEL = "playback";
    static final String ACTION_UPDATE = "com.niggun.app.MEDIA_UPDATE";
    static final String ACTION_CMD = "com.niggun.app.MEDIA_CMD";
    static final int NOTIFICATION_ID = 1;

    // current state, set by MainActivity from the page
    static volatile String title = "", artist = "", album = "", cover = "";
    static volatile boolean playing = false;
    static volatile long position = 0, duration = 0;

    static volatile PlaybackService instance;
    static volatile android.graphics.Bitmap widgetArt; // small copy of the cover for the home-screen widget

    private MediaSession session;
    private Bitmap art;
    private String artFor = "";
    private boolean foreground = false;

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "נגן", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        session = new MediaSession(this, "Rez");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.media("play", 0); }
            @Override public void onPause() { MainActivity.media("pause", 0); }
            @Override public void onSkipToNext() { MainActivity.media("next", 0); }
            @Override public void onSkipToPrevious() { MainActivity.media("prev", 0); }
            @Override public void onSeekTo(long pos) { MainActivity.media("seek", pos); }
            @Override public void onStop() { MainActivity.media("pause", 0); }
        });
        session.setSessionActivity(openApp());
        session.setActive(true);
        instance = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_CMD.equals(intent.getAction())) {
            MainActivity.media(intent.getStringExtra("cmd"), 0);
        }
        update();
        return START_NOT_STICKY;
    }

    private PendingIntent openApp() {
        Intent i = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification.Action action(int icon, String label, String cmd, int req) {
        Intent i = new Intent(this, PlaybackService.class).setAction(ACTION_CMD).putExtra("cmd", cmd);
        PendingIntent pi = PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), label, pi).build();
    }

    synchronized void update() {
        if (!cover.equals(artFor)) loadArt(cover);

        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration);
        if (art != null) md.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        session.setMetadata(md.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, position, playing ? 1f : 0f)
                .build());

        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        nb.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText(artist + (album.isEmpty() ? "" : " · " + album))
                .setContentIntent(openApp())
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(playing)
                .setShowWhen(false)
                .addAction(action(android.R.drawable.ic_media_previous, "הקודם", "prev", 11))
                .addAction(playing ? action(android.R.drawable.ic_media_pause, "השהה", "pause", 12)
                                   : action(android.R.drawable.ic_media_play, "נגן", "play", 12))
                .addAction(action(android.R.drawable.ic_media_next, "הבא", "next", 13))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (art != null) nb.setLargeIcon(art);
        Notification n = nb.build();

        NotificationManager nm = getSystemService(NotificationManager.class);
        if (playing) {
            try {
                if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                else startForeground(NOTIFICATION_ID, n);
                foreground = true;
            } catch (Exception e) {
                nm.notify(NOTIFICATION_ID, n); // Android refused foreground from the background: still show controls
            }
        } else {
            // paused: keep the controls, but let the notification be swiped away
            if (foreground) {
                if (Build.VERSION.SDK_INT >= 24) stopForeground(Service.STOP_FOREGROUND_DETACH);
                else stopForeground(false);
                foreground = false;
            }
            nm.notify(NOTIFICATION_ID, n);
        }
        RezWidget.push(this);
    }

    private void loadArt(final String path) {
        artFor = path;
        art = null;
        widgetArt = null;
        if (path.isEmpty()) return;
        new Thread(() -> {
            try {
                String sep = path.contains("?") ? "&" : "?";
                HttpURLConnection c = (HttpURLConnection) new URL(MainActivity.BASE + path + sep + "t=" + MainActivity.key(this)).openConnection();
                c.setConnectTimeout(2000);
                try (InputStream in = c.getInputStream()) {
                    Bitmap b = BitmapFactory.decodeStream(in);
                    if (b != null && path.equals(artFor)) {
                        art = Bitmap.createScaledBitmap(b, 512, 512 * b.getHeight() / Math.max(1, b.getWidth()), true);
                        widgetArt = Bitmap.createScaledBitmap(b, 192, 192 * b.getHeight() / Math.max(1, b.getWidth()), true);
                        update();
                    }
                }
            } catch (Exception ignored) { }
        }).start();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // app swiped away from recents while paused: clean up
        if (!playing) stopSelf();
    }

    @Override
    public void onDestroy() {
        instance = null;
        session.setActive(false);
        session.release();
        getSystemService(NotificationManager.class).cancel(NOTIFICATION_ID);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
