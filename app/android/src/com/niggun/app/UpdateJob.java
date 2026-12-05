package com.niggun.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Every few hours asks GitHub (and, on the home Wi-Fi, the PC) whether a newer Rez
 * was released and, if so, posts a notification. Tapping it opens Rez and installs it.
 */
public class UpdateJob extends JobService {
    static final int JOB_ID = 4202;
    static final String REPO = "ErezC12/rez";
    static final String PREFS = "rez";
    static final String CHANNEL = "updates";
    static final String ACTION_OPEN_UPDATES = "com.niggun.app.OPEN_UPDATES";

    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null) return;
        js.cancel(4201); // older job that only ran on Wi-Fi
        if (js.getPendingJob(JOB_ID) != null) return;
        js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(c, UpdateJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(3 * 60 * 60 * 1000L)
                .setPersisted(true)
                .build());
    }

    /** Remembered from the page: where the PC is and which version is installed. */
    static void remember(Context c, String pcAddr, String version) {
        c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("pc", pcAddr).putString("version", version).apply();
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(() -> {
            try { check(); } catch (Exception ignored) { }
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return true; }

    private void check() throws Exception {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        String pc = p.getString("pc", ""), current = p.getString("version", "");
        if (current.isEmpty()) return;
        String latest = "";
        try {
            JSONObject gh = getJson("https://api.github.com/repos/" + REPO + "/releases/latest");
            if (gh != null) latest = gh.optString("tag_name").replaceFirst("^v", "");
        } catch (Exception ignored) { }
        if (!pc.isEmpty()) {
            try {
                JSONObject home = getJson("http://" + pc + "/niggun/version");
                if (home != null && newer(home.optString("version"), latest)) latest = home.optString("version");
            } catch (Exception ignored) { }
        }
        if (newer(latest, current) && !latest.equals(p.getString("notified", ""))) {
            notifyUpdate(latest);
            p.edit().putString("notified", latest).apply();
        }
    }

    private static JSONObject getJson(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(6000);
        c.setReadTimeout(8000);
        c.setRequestProperty("User-Agent", "Rez-app");
        if (c.getResponseCode() != 200) return null;
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        try (InputStream in = c.getInputStream()) {
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) buf.write(b, 0, n);
        }
        return new JSONObject(buf.toString("UTF-8"));
    }

    static boolean newer(String a, String b) {
        String[] x = a.split("\\D+"), y = b.split("\\D+");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int u = i < x.length && !x[i].isEmpty() ? Integer.parseInt(x[i]) : 0;
            int v = i < y.length && !y[i].isEmpty() ? Integer.parseInt(y[i]) : 0;
            if (u != v) return u > v;
        }
        return false;
    }

    private void notifyUpdate(String version) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "עדכונים", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent open = new Intent(this, MainActivity.class).setAction(ACTION_OPEN_UPDATES).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, 3, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        nb.setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("🎉 גרסה חדשה של Rez")
                .setContentText("גרסה " + version + " מוכנה – לחץ כדי לעדכן")
                .setContentIntent(pi)
                .setAutoCancel(true);
        nm.notify(2, nb.build());
    }
}
