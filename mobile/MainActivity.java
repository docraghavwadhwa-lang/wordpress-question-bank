package com.nirmayacare.elixir;

import android.os.Bundle;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebResourceError;
import android.webkit.WebView;
import android.webkit.JavascriptInterface;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.KeyEvent;
import android.view.animation.Animation;
import android.view.animation.LinearInterpolator;
import android.view.animation.RotateAnimation;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.Locale;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

/** Serves question images (/qimg/*) from inside the APK and handles hardware volume buttons. */
public class MainActivity extends BridgeActivity {
  private FrameLayout opening;
  private TextToSpeech tts;
  private boolean ttsReady = false;

  /**
   * Android's WebView has no built-in speech voice (window.speechSynthesis is missing), which is
   * why "Listen to explanation" said audio wasn't allowed on this device. This bridge lets the
   * page speak through the phone's own text-to-speech engine: Indian English, a female voice
   * when the phone has one.
   */
  private void setUpSpeech() {
    tts = new TextToSpeech(this, status -> {
      if (status != TextToSpeech.SUCCESS) return;
      Locale in = new Locale("en", "IN");
      int r = tts.setLanguage(in);
      if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.UK);
      try {
        Voice best = null;
        int bestScore = -1000;
        for (Voice v : tts.getVoices()) {
          Locale l = v.getLocale();
          if (!"en".equals(l.getLanguage())) continue;
          String n = v.getName().toLowerCase(Locale.ROOT);
          int score = 0;
          if ("IN".equals(l.getCountry())) score += 20;
          if (n.contains("female") || n.contains("-ena-") || n.contains("-enc-") || n.contains("#female")) score += 12;
          if (n.contains("male") && !n.contains("female")) score -= 15;
          if (v.getQuality() >= Voice.QUALITY_HIGH) score += 4;
          if (v.getFeatures() != null && v.getFeatures().contains("notInstalled")) score -= 30;
          if (score > bestScore) { bestScore = score; best = v; }
        }
        if (best != null) tts.setVoice(best);
      } catch (Exception ignored) { }
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String id) { }
        @Override public void onDone(String id) { notifySpeech("end", id); }
        @Override public void onError(String id) { notifySpeech("error", id); }
        @Override public void onStop(String id, boolean interrupted) { notifySpeech("end", id); }
      });
      ttsReady = true;
    });
    bridge.getWebView().addJavascriptInterface(new Object() {
      @JavascriptInterface public boolean ready() { return ttsReady; }
      @JavascriptInterface public void speak(String text, float rate, String id) {
        if (!ttsReady) { notifySpeech("error", id); return; }
        tts.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));
        tts.setPitch(1.05f);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
      }
      @JavascriptInterface public void stop() { if (tts != null) tts.stop(); }
    }, "ElixirSpeech");
  }

  private void notifySpeech(String kind, String id) {
    runOnUiThread(() -> {
      if (bridge == null || bridge.getWebView() == null) return;
      String safe = id == null ? "" : id.replaceAll("[^A-Za-z0-9_-]", "");
      bridge.getWebView().evaluateJavascript(
          "window.dispatchEvent(new CustomEvent('elixir-speech', { detail: { kind: '" + kind + "', id: '" + safe + "' } }));", null);
    });
  }

  @Override
  public void onDestroy() {
    if (tts != null) { tts.stop(); tts.shutdown(); }
    super.onDestroy();
  }

  private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
  private void finishOpening() {
    runOnUiThread(() -> {
      if (opening != null && opening.getParent() instanceof ViewGroup) {
        ((ViewGroup) opening.getParent()).removeView(opening);
        opening = null;
      }
    });
  }

  private void showOpening() {
    opening = new FrameLayout(this);
    opening.setBackgroundColor(Color.rgb(23, 140, 142));
    ImageView logo = new ImageView(this);
    try (java.io.InputStream image = getAssets().open("public/opening_logo.png")) {
      logo.setImageBitmap(BitmapFactory.decodeStream(image));
    } catch (java.io.IOException ignored) { }
    logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
    FrameLayout.LayoutParams logoParams = new FrameLayout.LayoutParams(dp(224), dp(224), Gravity.CENTER);
    opening.addView(logo, logoParams);
    LinearLayout status = new LinearLayout(this);
    status.setOrientation(LinearLayout.VERTICAL);
    status.setGravity(Gravity.CENTER);
    View spinner = new View(this);
    spinner.setBackground(new ArcSpinner(dp(4)));
    LinearLayout.LayoutParams spinnerParams = new LinearLayout.LayoutParams(dp(30), dp(30));
    spinnerParams.gravity = Gravity.CENTER_HORIZONTAL;
    status.addView(spinner, spinnerParams);
    RotateAnimation spin = new RotateAnimation(0f, 360f,
        Animation.RELATIVE_TO_SELF, 0.5f, Animation.RELATIVE_TO_SELF, 0.5f);
    spin.setDuration(850L);
    spin.setRepeatCount(Animation.INFINITE);
    spin.setInterpolator(new LinearInterpolator());
    spinner.startAnimation(spin);
    TextView label = new TextView(this);
    label.setText("Loading modules…");
    label.setTextColor(Color.argb(222, 255, 255, 255));
    label.setTextSize(13);
    label.setLetterSpacing(0.18f);
    label.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    label.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    labelParams.gravity = Gravity.CENTER_HORIZONTAL;
    labelParams.topMargin = dp(24);
    status.addView(label, labelParams);
    FrameLayout.LayoutParams statusParams = new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
    statusParams.bottomMargin = dp(108);
    opening.addView(status, statusParams);
    addContentView(opening, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    bridge.getWebView().addJavascriptInterface(new Object() {
      @JavascriptInterface public void ready() {
        finishOpening();
      }
    }, "ElixirLaunch");
  }

  /** Hardware volume rocker handling: dispatches custom event to WebView while maintaining system sound */
  @Override
  public boolean dispatchKeyEvent(KeyEvent event) {
    int action = event.getAction();
    int keyCode = event.getKeyCode();
    if (action == KeyEvent.ACTION_DOWN) {
      if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
        runOnUiThread(() -> {
          if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('hardwareVolume', { detail: { direction: 'up' } }));", null);
          }
        });
      } else if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
        runOnUiThread(() -> {
          if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('hardwareVolume', { detail: { direction: 'down' } }));", null);
          }
        });
      }
    }
    return super.dispatchKeyEvent(event);
  }

  /** Bold launch spinner: a faint full ring with a thick white arc sweeping round it. */
  private static final class ArcSpinner extends Drawable {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

    ArcSpinner(int stroke) {
      paint.setStyle(Paint.Style.STROKE);
      paint.setStrokeWidth(stroke);
      paint.setStrokeCap(Paint.Cap.ROUND);
    }

    @Override public void draw(Canvas canvas) {
      RectF ring = new RectF(getBounds());
      float inset = paint.getStrokeWidth() / 2f + 1f;
      ring.inset(inset, inset);
      paint.setColor(Color.argb(48, 255, 255, 255));
      canvas.drawArc(ring, 0f, 360f, false, paint);
      paint.setColor(Color.WHITE);
      canvas.drawArc(ring, -90f, 110f, false, paint);
    }

    @Override public void setAlpha(int alpha) { }
    @Override public void setColorFilter(android.graphics.ColorFilter colorFilter) { }
    @Override public int getOpacity() { return android.graphics.PixelFormat.TRANSLUCENT; }
  }

  private WebResourceResponse local(WebResourceRequest r) {
    String p = r.getUrl().getPath();
    if (p == null || !p.startsWith("/qimg/")) return null;
    try {
      WebResourceResponse res = new WebResourceResponse("image/webp", null, getAssets().open("public" + p));
      java.util.Map<String, String> h = new java.util.HashMap<>();
      h.put("Access-Control-Allow-Origin", "*");
      h.put("Cache-Control", "max-age=31536000");
      res.setResponseHeaders(h);
      return res;
    } catch (Exception e) {
      return null; // not bundled: fall back to the network
    }
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // Block screenshots and screen recording of the app's content (also hides it in the recent-apps preview).
    getWindow().setFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE, android.view.WindowManager.LayoutParams.FLAG_SECURE);
    showOpening();
    setUpSpeech();
    // Let explanation audio start from the tap without the WebView's extra gesture rule.
    bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
    bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
      @Override
      public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        super.onReceivedError(v, r, e);
        // Let Capacitor's offline fallback remain usable instead of covering it forever.
        if (r.isForMainFrame()) finishOpening();
      }
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        WebResourceResponse res = local(r);
        return res != null ? res : super.shouldInterceptRequest(v, r);
      }
    });
    ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) {
        return local(r);
      }
    });
  }
}
