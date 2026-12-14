package ie.hitthebuzzer.tv;

import android.app.Activity;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.util.Locale;

/* Seanie's Game Night for Android TV / Google TV.
   Loads the shared live menu and provides the TV's fallback voice for Seanie. */
public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    static final String URL = "https://aarondoyle2026.github.io/games/?app=1";
    WebView web;
    TextToSpeech tts;
    volatile boolean ttsReady = false;
    int uttN = 0;
    long lastBack = 0;
    boolean backPending = false;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        web = new WebView(this);
        web.setBackgroundColor(0xFF120F2A);
        setContentView(web);
        hideBars();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView v, int code, String desc, String failing) {
                v.loadData("<html><body style='background:#120f2a;color:#fff;font-family:sans-serif;text-align:center;padding-top:20vh'>"
                    + "<h1 style='color:#ffd23f'>Seanie's Game Night</h1><h2>Can't reach the internet.</h2><p style='font-size:24px'>Check the Wi-Fi, then press OK to try again.</p></body></html>", "text/html", "utf-8");
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidTTS");
        tts = new TextToSpeech(this, this);
        web.loadUrl(URL);
    }

    void hideBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) { return; }
        int r = tts.setLanguage(new Locale("en", "IE"));
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) { tts.setLanguage(Locale.UK); }
        try {
            Voice best = null;
            for (Voice v : tts.getVoices()) {
                if (v.isNetworkConnectionRequired()) { continue; }
                String l = v.getLocale().toString();
                if (!(l.startsWith("en_IE") || l.startsWith("en_GB"))) { continue; }
                if (best == null) { best = v; }
                String n = v.getName().toLowerCase(Locale.ROOT);
                if (n.contains("male") && !n.contains("female")) { best = v; break; }
                if (n.contains("rjs")) { best = v; break; }
            }
            if (best != null) { tts.setVoice(best); }
        } catch (Exception e) { }
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { done(); }
            @Override public void onError(String id) { done(); }
        });
        ttsReady = true;
    }

    void done() {
        runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.__ttsDone&&window.__ttsDone()", null); } });
    }

    class Bridge {
        @JavascriptInterface public boolean ready() { return ttsReady; }
        @JavascriptInterface public void speak(String text, float rate, float pitch, float vol) {
            if (!ttsReady) { return; }
            Bundle b = new Bundle();
            b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, vol);
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, b, "u" + (uttN++));
        }
        @JavascriptInterface public void stop() { if (ttsReady) { tts.stop(); } }
    }

    void press(String key) {
        web.evaluateJavascript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'" + key + "',code:'" + key + "',bubbles:true,cancelable:true}))", null);
    }

    void leaveMenu() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 2500) { finish(); }
        else { lastBack = now; Toast.makeText(this, "Press Back again to leave Game Night", Toast.LENGTH_SHORT).show(); }
    }

    void goBack() {
        if (backPending || isFinishing()) { return; }
        backPending = true;
        web.evaluateJavascript("!!(window.DessieRemote && window.DessieRemote.back())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                backPending = false;
                if (isFinishing()) { return; }
                if ("true".equals(handled)) { lastBack = 0; }
                else { leaveMenu(); }
            }
        });
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean ok = k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER
            || k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || k == KeyEvent.KEYCODE_BUTTON_A;
        if (ok) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                if (web.getUrl() == null || !web.getUrl().startsWith("http")) { web.loadUrl(URL); } else { press("Enter"); }
            }
            return true;
        }
        String arrow = k == KeyEvent.KEYCODE_DPAD_UP ? "ArrowUp" : k == KeyEvent.KEYCODE_DPAD_DOWN ? "ArrowDown"
            : k == KeyEvent.KEYCODE_DPAD_LEFT ? "ArrowLeft" : k == KeyEvent.KEYCODE_DPAD_RIGHT ? "ArrowRight" : null;
        if (arrow != null) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) { press(arrow); }
            return true;
        }
        if (k == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP) { goBack(); }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); hideBars(); }
    @Override protected void onPause() { web.onPause(); if (ttsReady) { tts.stop(); } super.onPause(); }
    @Override protected void onDestroy() { if (tts != null) { tts.shutdown(); } web.destroy(); super.onDestroy(); }
}
