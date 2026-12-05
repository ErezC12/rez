package com.niggun.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/**
 * Home-screen player: the cover and name of the song that is playing, with
 * previous / play-pause / next. Tapping the cover or the name opens Rez.
 * The page tells PlaybackService what plays; the service refreshes this widget.
 */
public class RezWidget extends AppWidgetProvider {
    static final String ACTION = "com.niggun.app.WIDGET_CMD";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        push(c);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        if (ACTION.equals(intent.getAction())) {
            String cmd = intent.getStringExtra("cmd");
            if (MainActivity.current.get() != null) {
                if ("toggle".equals(cmd)) cmd = PlaybackService.playing ? "pause" : "play";
                MainActivity.media(cmd, 0);
            } else {
                // Rez is closed: open it (the page starts playing what was last played)
                Intent open = new Intent(c, MainActivity.class)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        .putExtra("widgetCmd", "toggle".equals(cmd) ? "play" : cmd);
                try { c.startActivity(open); } catch (Exception ignored) { }
            }
            return;
        }
        super.onReceive(c, intent);
    }

    private static PendingIntent cmd(Context c, String cmd, int req) {
        Intent i = new Intent(c, RezWidget.class).setAction(ACTION).putExtra("cmd", cmd);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Redraws every Rez widget on the home screen with the current song. */
    static void push(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, RezWidget.class));
            if (ids == null || ids.length == 0) return;
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            String title = PlaybackService.title;
            boolean has = title != null && !title.isEmpty();
            v.setTextViewText(R.id.wTitle, has ? title : "Rez");
            String sub = PlaybackService.artist;
            v.setTextViewText(R.id.wArtist, has ? (sub == null ? "" : sub) : "לחץ כדי לפתוח");
            if (PlaybackService.widgetArt != null && has) v.setImageViewBitmap(R.id.wArt, PlaybackService.widgetArt);
            else v.setImageViewResource(R.id.wArt, R.mipmap.ic_launcher);
            v.setImageViewResource(R.id.wPlay, PlaybackService.playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play);
            Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent openPi = PendingIntent.getActivity(c, 21, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(R.id.wArt, openPi);
            v.setOnClickPendingIntent(R.id.wText, openPi);
            v.setOnClickPendingIntent(R.id.wPrev, cmd(c, "prev", 22));
            v.setOnClickPendingIntent(R.id.wPlay, cmd(c, "toggle", 23));
            v.setOnClickPendingIntent(R.id.wNext, cmd(c, "next", 24));
            m.updateAppWidget(ids, v);
        } catch (Exception ignored) { }
    }
}
