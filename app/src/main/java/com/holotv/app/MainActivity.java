package com.holotv.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.CookieHandler;
import java.net.CookiePolicy;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://moviebot3-edge.rawcreator36.workers.dev";
    private static final String UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";

    private final ExecutorService priorityPool = Executors.newFixedThreadPool(16);
    private final ExecutorService bgPool = Executors.newFixedThreadPool(4);

    private WebView webView;
    private FrameLayout rootLayout;
    private ProgressBar progressBar;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private String fastJs = "";

    private String loadAsset(String name) {
        try (InputStream is = getAssets().open(name);
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) != -1) baos.write(buf, 0, n);
            return baos.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    private String formatBytes(long bytes) {
        if (bytes <= 0) return "";
        if (bytes >= 1073741824L) {
            return String.format(Locale.US, "%.2f GB", bytes / 1073741824.0);
        }
        return String.format(Locale.US, "%d MB", Math.max(1L, Math.round(bytes / 1048576.0)));
    }

    private boolean hasVideoMagic(byte[] b, int len) {
        if (len < 8) return false;
        // MKV / WebM (EBML: 1A 45 DF A3)
        if ((b[0] & 0xFF) == 0x1A && (b[1] & 0xFF) == 0x45 && (b[2] & 0xFF) == 0xDF && (b[3] & 0xFF) == 0xA3) return true;
        // MP4 / MOV (....ftyp)
        if (b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p') return true;
        // AVI (RIFF)
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F') return true;
        // MPEG-TS (0x47 sync byte)
        if ((b[0] & 0xFF) == 0x47) return true;
        return false;
    }

    private void runFetchTask(ExecutorService pool, final String reqId, final String urlStr, final String referer) {
        pool.execute(() -> {
            String body = "";
            String finalUrl = urlStr;
            int status = 0;
            HttpURLConnection conn = null;
            try {
                String cur = urlStr;
                for (int hop = 0; hop < 5; hop++) {
                    conn = (HttpURLConnection) new URL(cur).openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(4500);
                    conn.setReadTimeout(6000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("Connection", "keep-alive");
                    conn.setRequestProperty("User-Agent", UA);
                    if (referer != null && !referer.isEmpty()) {
                        conn.setRequestProperty("Referer", referer);
                    }
                    status = conn.getResponseCode();
                    if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || loc.isEmpty()) break;
                        cur = new URL(new URL(cur), loc).toString();
                        finalUrl = cur;
                        continue;
                    }
                    finalUrl = conn.getURL().toString();
                    InputStream is = (status >= 200 && status < 400) ? conn.getInputStream() : conn.getErrorStream();
                    if (is != null) {
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384];
                        int n;
                        int total = 0;
                        while ((n = is.read(buf)) != -1) {
                            baos.write(buf, 0, n);
                            total += n;
                            if (total > 700000) break;
                        }
                        is.close();
                        body = baos.toString("UTF-8");
                    }
                    break;
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
            final int fStatus = status;
            final String fUrl = finalUrl;
            final String b64 = Base64.encodeToString(body.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
            runOnUiThread(() -> webView.evaluateJavascript(
                "window.__mb3NativeCb && window.__mb3NativeCb(" + JSONObject.quote(reqId) + "," + fStatus + "," + JSONObject.quote(fUrl) + "," + JSONObject.quote(b64) + ");",
                null
            ));
        });
    }

    public class Bridge {
        @JavascriptInterface
        public void openExternal(String url) {
            if (url == null || url.isEmpty()) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void playDirectVideo(String url, String title) {
            if (url == null || url.isEmpty()) return;
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(Uri.parse(url), "video/*");
                    if (title != null && !title.isEmpty()) i.putExtra("title", title);
                    startActivity(Intent.createChooser(i, "Play with Video Player"));
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void fetchAsync(final String reqId, final String urlStr, final String referer) {
            runFetchTask(priorityPool, reqId, urlStr, referer);
        }

        @JavascriptInterface
        public void fetchBgAsync(final String reqId, final String urlStr, final String referer) {
            runFetchTask(bgPool, reqId, urlStr, referer);
        }

        @JavascriptInterface
        public void verifyMediaAsync(final String reqId, final String urlStr, final String referer) {
            priorityPool.execute(() -> {
                boolean ok = false;
                String finalUrl = urlStr;
                String mime = "";
                String sizeStr = "";
                long totalBytes = -1L;
                HttpURLConnection conn = null;
                try {
                    String cur = urlStr;
                    for (int hop = 0; hop < 6; hop++) {
                        conn = (HttpURLConnection) new URL(cur).openConnection();
                        conn.setRequestMethod("GET");
                        conn.setConnectTimeout(3800);
                        conn.setReadTimeout(4500);
                        conn.setInstanceFollowRedirects(false);
                        conn.setRequestProperty("Connection", "keep-alive");
                        conn.setRequestProperty("User-Agent", UA);
                        conn.setRequestProperty("Range", "bytes=0-63");
                        if (referer != null && !referer.isEmpty()) {
                            conn.setRequestProperty("Referer", referer);
                        }
                        int st = conn.getResponseCode();
                        if (st == 301 || st == 302 || st == 303 || st == 307 || st == 308) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            if (loc == null || loc.isEmpty()) break;
                            cur = new URL(new URL(cur), loc).toString();
                            finalUrl = cur;
                            continue;
                        }
                        finalUrl = conn.getURL().toString();
                        if (st != 200 && st != 206) break;

                        String ct = conn.getContentType();
                        mime = ct == null ? "" : ct.toLowerCase(Locale.US);
                        String cd = conn.getHeaderField("Content-Disposition");
                        String cdLow = cd == null ? "" : cd.toLowerCase(Locale.US);
                        String cr = conn.getHeaderField("Content-Range");
                        if (cr != null && cr.contains("/")) {
                            try {
                                String tot = cr.substring(cr.lastIndexOf('/') + 1).trim();
                                if (!"*".equals(tot)) totalBytes = Long.parseLong(tot);
                            } catch (Exception ignored) {}
                        }
                        if (totalBytes <= 0) {
                            totalBytes = conn.getContentLengthLong();
                        }

                        byte[] head = new byte[32];
                        int n = 0;
                        InputStream is = conn.getInputStream();
                        if (is != null) {
                            n = is.read(head);
                            is.close();
                        }

                        boolean isHtmlOrText = mime.contains("text/html") || mime.contains("text/plain")
                            || mime.contains("application/json") || mime.contains("text/xml")
                            || mime.contains("image/") || mime.contains("javascript") || mime.contains("text/css");
                        if (!isHtmlOrText && n > 0) {
                            String headStr = new String(head, 0, Math.min(n, 24), StandardCharsets.ISO_8859_1).toLowerCase(Locale.US).trim();
                            if (headStr.startsWith("<!doctype") || headStr.startsWith("<html") || headStr.startsWith("<head") || headStr.startsWith("<script")) {
                                isHtmlOrText = true;
                            }
                        }

                        boolean magic = hasVideoMagic(head, n);
                        boolean looksMedia = mime.startsWith("video/")
                            || mime.contains("octet-stream")
                            || mime.contains("force-download")
                            || mime.contains("matroska")
                            || mime.contains("mp4")
                            || mime.contains("x-download")
                            || cdLow.contains("attachment")
                            || cdLow.contains(".mkv")
                            || cdLow.contains(".mp4")
                            || magic;

                        boolean bigEnough = (totalBytes >= 5000000L) || (totalBytes < 0 && magic);
                        if (!isHtmlOrText && looksMedia && bigEnough) {
                            ok = true;
                            if (totalBytes >= 5000000L) sizeStr = formatBytes(totalBytes);
                        }
                        break;
                    }
                } catch (Exception ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }

                String jsonStr = "{}";
                try {
                    JSONObject o = new JSONObject();
                    o.put("ok", ok);
                    o.put("finalUrl", finalUrl);
                    o.put("sizeStr", sizeStr);
                    o.put("mime", mime);
                    jsonStr = o.toString();
                } catch (Exception ignored) {}

                final String fJson = jsonStr;
                runOnUiThread(() -> webView.evaluateJavascript(
                    "window.__mb3VerifyCb && window.__mb3VerifyCb(" + JSONObject.quote(reqId) + "," + JSONObject.quote(fJson) + ");",
                    null
                ));
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        System.setProperty("http.keepAlive", "true");
        System.setProperty("http.maxConnections", "24");
        CookieHandler.setDefault(new java.net.CookieManager(null, CookiePolicy.ACCEPT_ALL));
        fastJs = loadAsset("mb3_fast.js");

        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.parseColor("#0B0D14"));
        w.setNavigationBarColor(Color.parseColor("#0B0D14"));

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#0B0D14"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0D14"));
        rootLayout.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setIndeterminate(true);
        rootLayout.addView(progressBar, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 10));

        setContentView(rootLayout);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " HoloTVAPK/7.0");

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                progressBar.setVisibility(View.VISIBLE);
                if (!fastJs.isEmpty()) view.evaluateJavascript(fastJs, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progressBar.setVisibility(View.GONE);
                if (!fastJs.isEmpty()) view.evaluateJavascript(fastJs, null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String u = req.getUrl().toString();
                if (u.startsWith("tg:") || u.contains("t.me/") || u.startsWith("intent:") || u.startsWith("whatsapp:")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u)));
                    } catch (Exception ignored) {}
                    return true;
                }
                return false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    String html = "<html><body style='background:#0B0D14;color:#fff;font-family:sans-serif;text-align:center;padding:40% 20px;'>"
                        + "<h2>Connection Issue</h2>"
                        + "<p style='color:#aaa'>Internet check karein ya retry dabain.</p>"
                        + "<button onclick=\"location.href='" + APP_URL + "'\" style='background:#FF0000;color:#fff;border:none;padding:12px 28px;border-radius:8px;font-size:16px;'>Retry</button>"
                        + "</body></html>";
                    view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                rootLayout.addView(customView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                webView.setVisibility(View.GONE);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                rootLayout.removeView(customView);
                customView = null;
                if (customViewCallback != null) customViewCallback.onCustomViewHidden();
                webView.setVisibility(View.VISIBLE);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception ignored) {}
        });

        webView.loadUrl(APP_URL);
    }

    @Override
    protected void onDestroy() {
        priorityPool.shutdownNow();
        bgPool.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (customView != null) {
            webView.getWebChromeClient().onHideCustomView();
        } else if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
