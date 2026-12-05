package com.niggun.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.IntentSender;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;
import java.util.ArrayList;

/**
 * Niggun for Android: a full-screen window onto the Niggun engine, which runs
 * inside Termux (Python + yt-dlp + ffmpeg) at http://localhost:8770.
 * The app starts the engine by itself, accepts links shared from YouTube and
 * installs app updates that the engine downloaded from the PC.
 */
public class MainActivity extends Activity {
    static final String BASE = "http://localhost:8770";
    /** This install's own key for the engine (made on first run, never in the code). */
    static String KEY = "";
    static final int VERSION = @@VERSION_CODE@@;
    static final String TERMUX = "com.termux";
    static final String RUN_PERMISSION = "com.termux.permission.RUN_COMMAND";
    static final String ACTION_INSTALL_STATUS = "com.niggun.app.INSTALL_STATUS";
    static final String LOGO = "<svg viewBox='0 0 512 512' width='84' height='84'><defs><linearGradient id='b' x1='0' y1='0' x2='0' y2='1'>"
            + "<stop offset='0' stop-color='#1d1640'/><stop offset='1' stop-color='#3a1f63'/></linearGradient><linearGradient id='f' x1='0' y1='0' x2='1' y2='1'>"
            + "<stop offset='0' stop-color='#7c5cff'/><stop offset='1' stop-color='#ff4f8b'/></linearGradient></defs><rect width='512' height='512' rx='116' fill='url(#b)'/>"
            + "<g fill='url(#f)'><rect x='226' y='92' width='60' height='34' rx='17'/><rect x='196' y='140' width='120' height='34' rx='17'/>"
            + "<rect x='166' y='188' width='180' height='34' rx='17'/><rect x='140' y='236' width='232' height='34' rx='17'/>"
            + "<rect x='112' y='284' width='288' height='34' rx='17'/><rect x='86' y='332' width='340' height='34' rx='17'/></g>"
            + "<rect x='236' y='380' width='40' height='52' rx='12' fill='#ff7ab0'/></svg>";

    static WeakReference<MainActivity> current = new WeakReference<>(null);
    private boolean askedNotifications = false;

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String pendingShare;
    private boolean pendingOpenUpdates = false;
    private String pendingWidgetCmd;
    private boolean appLoaded = false;
    private boolean starting = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        applyBars(systemDark());

        current = new WeakReference<>(this);
        key(this);
        web = new WebView(this);
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " NiggunApp/" + VERSION);
        web.addJavascriptInterface(new Bridge(), "NiggunApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String host = u.getHost();
                if ("localhost".equals(host) || "127.0.0.1".equals(host)) return false;
                // anything else (e.g. "listen on YouTube") opens outside the app
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (url.startsWith(BASE)) {
                    appLoaded = true;
                    deliverShare();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame() && req.getUrl().toString().startsWith(BASE)) {
                    appLoaded = false;
                    startEngine();
                }
            }
        });
        web.setBackgroundColor(systemDark() ? Color.rgb(0x0f, 0x0e, 0x17) : Color.rgb(0xf4, 0xf5, 0xf9));
        setContentView(web);
        handleIntent(getIntent());
        startEngine();
        try { UpdateJob.schedule(this); } catch (Exception ignored) { }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!appLoaded && !starting) startEngine();
    }

    // Music keeps playing in the background: the WebView is never paused here.

    boolean systemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Status/navigation bar colours that match the page's light or dark theme. */
    void applyBars(boolean dark) {
        getWindow().setStatusBarColor(dark ? Color.rgb(0x0f, 0x0e, 0x17) : Color.rgb(0x15, 0x13, 0x1f));
        getWindow().setNavigationBarColor(dark ? Color.rgb(0x1a, 0x18, 0x26) : Color.WHITE);
        if (Build.VERSION.SDK_INT >= 26) {
            int flags = getWindow().getDecorView().getSystemUiVisibility();
            flags = dark ? flags & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                         : flags | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        // the phone switched between day and night: let the page follow (if set to "by device")
        web.evaluateJavascript("window.niggunTheme && window.niggunTheme()", null);
    }

    @Override
    protected void onDestroy() {
        // the page (and its audio) is gone: remove the player notification too
        stopService(new Intent(this, PlaybackService.class));
        super.onDestroy();
    }

    /** A command from the notification / lock screen / headset, sent to the page's player. */
    static void media(String cmd, long arg) {
        MainActivity a = current.get();
        if (a == null || cmd == null) return;
        a.ui.post(() -> a.web.evaluateJavascript(
                "window.niggunMedia && window.niggunMedia(" + JSONObject.quote(cmd) + "," + arg + ")", null));
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.niggunBack ? window.niggunBack() : false", value -> {
            if (!"true".equals(value)) moveTaskToBack(true);
        });
    }

    // ------------------------------------------------------------ intents

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        if (intent.getStringExtra("widgetCmd") != null) {
            // a widget button while Rez was closed: run it once the page is ready
            pendingWidgetCmd = intent.getStringExtra("widgetCmd");
            deliverShare();
        }
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null && !text.trim().isEmpty()) {
                pendingShare = text;
                deliverShare();
            }
        } else if (UpdateJob.ACTION_OPEN_UPDATES.equals(intent.getAction())) {
            pendingOpenUpdates = true;
            deliverShare();
        } else if (ACTION_INSTALL_STATUS.equals(intent.getAction())) {
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) startActivity(confirm);
            } else if (status != PackageInstaller.STATUS_SUCCESS) {
                toast("עדכון האפליקציה לא הושלם");
            }
        }
    }

    private void deliverShare() {
        if (pendingWidgetCmd != null && appLoaded) {
            final String cmd = pendingWidgetCmd;
            pendingWidgetCmd = null;
            ui.postDelayed(() -> media(cmd, 0), 1200); // let the page restore the last song first
        }
        if (pendingOpenUpdates && appLoaded) {
            pendingOpenUpdates = false;
            web.evaluateJavascript("window.niggunOpenUpdates && window.niggunOpenUpdates()", null);
        }
        if (pendingShare == null || !appLoaded) return;
        String js = "window.niggunShared && window.niggunShared(" + JSONObject.quote(pendingShare) + ")";
        pendingShare = null;
        web.evaluateJavascript(js, null);
    }

    // ------------------------------------------------------------ engine (Termux)

    static String key(Context c) {
        if (!KEY.isEmpty()) return KEY;
        SharedPreferences p = c.getSharedPreferences(UpdateJob.PREFS, MODE_PRIVATE);
        String k = p.getString("key", "");
        if (k.length() < 20) {
            byte[] b = new byte[24];
            new SecureRandom().nextBytes(b);
            k = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
            p.edit().putString("key", k).apply();
        }
        KEY = k;
        return k;
    }

    private void startEngine() {
        if (starting) return;
        starting = true;
        showMessage("loading", "פותח את Rez…", "", false);
        new Thread(() -> {
            try {
                if (!paired()) {
                    if (!termuxInstalled()) {
                        ui.post(() -> showMessage("error", "חסרה האפליקציה Termux",
                                "Rez משתמש ב-Termux כדי להוריד שירים. התקן אותה מ-F-Droid והרץ את קובץ ההתקנה של Rez.", false));
                        return;
                    }
                    if (checkSelfPermission(RUN_PERMISSION) != PackageManager.PERMISSION_GRANTED) {
                        ui.post(() -> requestPermissions(new String[]{RUN_PERMISSION}, 1));
                        return;
                    }
                    runInTermux();
                    for (int i = 0; i < 60 && !paired(); i++) Thread.sleep(500);
                }
                if (paired()) {
                    ui.post(() -> web.loadUrl(BASE + "/?app=1&t=" + KEY));
                } else {
                    ui.post(() -> showMessage("error", "Rez לא הצליח לעלות",
                            "פתח את Termux פעם אחת (Rez יופעל שם מעצמו) ואז חזור לכאן ולחץ \"נסה שוב\".", true));
                }
            } catch (InterruptedException ignored) {
            } finally {
                starting = false;
            }
        }).start();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == 2) return; // notifications: nothing to do
        starting = false;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            startEngine();
        } else {
            showMessage("error", "נדרשת הרשאה",
                    "כדי ש-Rez יוכל להפעיל את מנוע ההורדה לבד, אשר את ההרשאה \"הפעלת פקודות ב-Termux\".", true);
        }
    }

    private boolean termuxInstalled() {
        try {
            getPackageManager().getPackageInfo(TERMUX, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private void runInTermux() {
        Intent i = new Intent();
        i.setClassName(TERMUX, "com.termux.app.RunCommandService");
        i.setAction("com.termux.RUN_COMMAND");
        i.putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/niggun");
        i.putExtra("com.termux.RUN_COMMAND_ARGUMENTS", new String[]{"--no-open", "--app-key", KEY});
        i.putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home");
        i.putExtra("com.termux.RUN_COMMAND_BACKGROUND", true);
        try {
            startService(i);
        } catch (Exception e) {
            if (Build.VERSION.SDK_INT >= 26) {
                try { startForegroundService(i); } catch (Exception ignored) { }
            }
        }
    }

    /** The engine is up and knows this install's key. */
    private boolean paired() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(BASE + "/health?t=" + KEY).openConnection();
            c.setConnectTimeout(700);
            c.setReadTimeout(1500);
            if (c.getResponseCode() != 200) return false;
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] b = new byte[2048];
                int n;
                while ((n = in.read(b)) > 0) buf.write(b, 0, n);
            }
            c.disconnect();
            return new JSONObject(buf.toString("UTF-8")).optBoolean("paired");
        } catch (Exception e) {
            return false;
        }
    }

    private void showMessage(String kind, String title, String text, boolean buttons) {
        appLoaded = false;
        String spinner = "loading".equals(kind)
                ? "<div class='sp'></div>" : "<img src='data:,' style='display:none'>";
        String html = "<!doctype html><html dir='rtl'><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;"
                + "background:#f4f5f9;color:#171b29;text-align:center}div.b{max-width:330px;padding:24px}"
                + "@media (prefers-color-scheme:dark){body{background:#0f0e17;color:#ecebf5}p{color:#a6a3bb!important}}"
                + ".logo{width:84px;height:84px;margin:0 auto 16px}h2{margin:0 0 8px;font-size:20px}p{color:#6b7286;line-height:1.7;margin:0 0 18px}"
                + "button{display:block;width:100%;height:46px;border:0;border-radius:12px;background:#6a4cff;color:#fff;font-size:15px;"
                + "font-weight:600;margin-top:10px}button.l{background:none;color:#6a4cff}"
                + ".sp{width:34px;height:34px;border:4px solid #ddd6ff;border-top-color:#6a4cff;border-radius:50%;margin:8px auto;"
                + "animation:r 1s linear infinite}@keyframes r{to{transform:rotate(360deg)}}</style></head><body><div class='b'>"
                + "<div class='logo'>" + LOGO + "</div><h2>" + title + "</h2><p>" + text + "</p>" + spinner
                + (buttons ? "<button onclick='NiggunApp.retry()'>נסה שוב</button>"
                        + "<button class='l' onclick='NiggunApp.openTermux()'>פתח את Termux</button>" : "")
                + "</div></body></html>";
        web.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
    }

    private void toast(String msg) {
        ui.post(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    // ------------------------------------------------------------ app updates

    private void installUpdate() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            toast("אשר ל-Rez להתקין עדכונים, ואז לחץ שוב על \"עדכן את האפליקציה\"");
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            return;
        }
        new Thread(() -> {
            try {
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                int id = pi.createSession(params);
                PackageInstaller.Session session = pi.openSession(id);
                HttpURLConnection c = (HttpURLConnection) new URL(BASE + "/update/apk?t=" + KEY).openConnection();
                c.setConnectTimeout(3000);
                if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                try (InputStream in = c.getInputStream(); OutputStream out = session.openWrite("niggun.apk", 0, -1)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    session.fsync(out);
                }
                Intent status = new Intent(this, MainActivity.class).setAction(ACTION_INSTALL_STATUS);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                IntentSender sender = PendingIntent.getActivity(this, 7, status, flags).getIntentSender();
                session.commit(sender);
                session.close();
            } catch (Exception e) {
                toast("הורדת העדכון נכשלה: " + e.getMessage());
            }
        }).start();
    }

    static final int REQ_VOICE = 9;

    void startVoice() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "he-IL")
                .putExtra("android.speech.extra.EXTRA_ADDITIONAL_LANGUAGES", new String[]{"en-US"})
                .putExtra(RecognizerIntent.EXTRA_PROMPT, "אמרו שם של שיר או אמן")
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            startActivityForResult(i, REQ_VOICE);
        } catch (ActivityNotFoundException e) {
            toast("לא נמצא בטלפון זיהוי דיבור (אפליקציית Google)");
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_VOICE || res != RESULT_OK || data == null) return;
        ArrayList<String> heard = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (heard == null || heard.isEmpty() || web == null) return;
        web.evaluateJavascript("window.niggunVoice && window.niggunVoice(" + JSONObject.quote(heard.get(0)) + ")", null);
    }

    /** Called from the Niggun page (only pages from localhost are ever loaded). */
    class Bridge {
        @JavascriptInterface public int version() { return VERSION; }

        @JavascriptInterface public void setUpdateInfo(String pcAddr, String version) {
            UpdateJob.remember(MainActivity.this, pcAddr, version);
        }

        @JavascriptInterface public boolean systemDark() { return MainActivity.this.systemDark(); }

        /** The phone's font-size setting, in percent (100 = normal). */
        @JavascriptInterface public int fontScale() {
            return Math.round(getResources().getConfiguration().fontScale * 100);
        }

        @JavascriptInterface public void setBars(boolean dark) { ui.post(() -> applyBars(dark)); }

        @JavascriptInterface public void retry() {
            ui.post(() -> { starting = false; startEngine(); });
        }

        @JavascriptInterface public void openTermux() {
            Intent i = getPackageManager().getLaunchIntentForPackage(TERMUX);
            if (i != null) startActivity(i);
        }

        @JavascriptInterface public void installUpdate() {
            ui.post(MainActivity.this::installUpdate);
        }

        /** The page reports what is playing: shown in the notification and on the lock screen. */
        @JavascriptInterface public void media(String json) {
            try {
                JSONObject o = new JSONObject(json);
                PlaybackService.title = o.optString("title");
                PlaybackService.artist = o.optString("artist");
                PlaybackService.album = o.optString("album");
                PlaybackService.cover = o.optString("cover");
                PlaybackService.playing = o.optBoolean("playing");
                PlaybackService.position = o.optLong("pos");
                PlaybackService.duration = o.optLong("dur");
            } catch (Exception e) {
                return;
            }
            PlaybackService svc = PlaybackService.instance;
            if (svc != null) {
                svc.update();
            } else if (PlaybackService.playing) {
                ui.post(() -> {
                    if (Build.VERSION.SDK_INT >= 33 && !askedNotifications
                            && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                        askedNotifications = true;
                        requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 2);
                    }
                    Intent i = new Intent(MainActivity.this, PlaybackService.class).setAction(PlaybackService.ACTION_UPDATE);
                    try {
                        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
                    } catch (Exception ignored) { }
                });
            }
        }

        /** Voice search: Google's speech dialog; what was heard goes back to the page. */
        @JavascriptInterface public void voice() { ui.post(MainActivity.this::startVoice); }

        @JavascriptInterface public void restartEngine() {
            ui.postDelayed(() -> { starting = false; startEngine(); }, 2500);
        }
    }
}
