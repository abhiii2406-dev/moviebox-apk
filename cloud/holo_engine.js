/* HOLO_ENGINE_V=9.0 */
(function(){
  if (window.__HOLO_TV_V9__) return;
  window.__HOLO_TV_V9__ = true;

  // Clear older caches once so v9 fresh verified data loads cleanly
  try {
    Object.keys(localStorage).forEach(function(k) {
      if (/^(?:mb3_|holo_(?:m|vt|p|s|r|ow|fn|hp)_v[1-8]_)/.test(k)) localStorage.removeItem(k);
    });
  } catch (_) {}

  if (!window.Telegram) window.Telegram = {};
  if (!window.Telegram.WebApp) {
    window.Telegram.WebApp = {
      initData: 'user=%7B%22id%22%3A999999999%2C%22first_name%22%3A%22Guest%22%7D',
      initDataUnsafe: { user: { id: 999999999, first_name: 'Guest', username: 'holo_user' } },
      version: '7.0', platform: 'android', colorScheme: 'dark', isExpanded: true,
      ready: function(){}, expand: function(){}, close: function(){},
      BackButton: { show: function(){}, hide: function(){}, onClick: function(){} },
      MainButton: { show: function(){}, hide: function(){}, setText: function(){}, onClick: function(){} },
      HapticFeedback: { impactOccurred: function(){}, notificationOccurred: function(){} },
      openLink: function(u){ if (window.AndroidBridge) window.AndroidBridge.openExternal(u); },
      openTelegramLink: function(u){ if (window.AndroidBridge) window.AndroidBridge.openExternal(u); }
    };
  }

  const BASE = "https://new17.hdhub4u.cl";
  const HP_BASE = "https://hdplay4u.tv";
  const SRCH = "https://search.pingora.fyi/collections/post/documents/search";
  const origFetch = window.fetch.bind(window);
  const pending = {};
  const vPending = {};
  const inflight = {};
  let seq = 0;

  function rebrandUI() {
    try {
      document.title = "HOLO TV";
      const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (n.nodeValue && /MOVIE\s*BOX/i.test(n.nodeValue)) {
          n.nodeValue = n.nodeValue.replace(/MOVIE\s*BOX/ig, "HOLO TV");
        }
      }
    } catch (_) {}
  }
  setTimeout(rebrandUI, 250);
  setTimeout(rebrandUI, 1400);

  window.__mb3NativeCb = function(id, status, finalUrl, b64) {
    const fn = pending[id];
    if (!fn) return;
    delete pending[id];
    let text = "";
    try {
      const bin = atob(b64 || "");
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      text = new TextDecoder("utf-8").decode(bytes);
    } catch (_) {
      try { text = atob(b64 || ""); } catch (_) {}
    }
    fn({ ok: status >= 200 && status < 300, status: status, finalUrl: finalUrl || "", text: text });
  };

  window.__mb3VerifyCb = function(id, jsonStr) {
    const fn = vPending[id];
    if (!fn) return;
    delete vPending[id];
    try { fn(JSON.parse(jsonStr || "{}")); } catch (_) { fn({ ok: false }); }
  };

  function nativeGet(url, ref, ms, isBg) {
    return new Promise(function(resolve) {
      if (!window.AndroidBridge || !window.AndroidBridge.fetchAsync) {
        return resolve({ ok: false, status: 0, finalUrl: url, text: "" });
      }
      const id = "r_" + (++seq) + "_" + Date.now();
      const timer = setTimeout(function() {
        if (pending[id]) {
          delete pending[id];
          resolve({ ok: false, status: 408, finalUrl: url, text: "" });
        }
      }, ms || 7000);
      pending[id] = function(res) {
        clearTimeout(timer);
        resolve(res);
      };
      if (isBg && window.AndroidBridge.fetchBgAsync) {
        window.AndroidBridge.fetchBgAsync(id, url, ref || "");
      } else {
        window.AndroidBridge.fetchAsync(id, url, ref || "");
      }
    });
  }

  function verifyMedia(url, ref, ms) {
    return new Promise(function(resolve) {
      if (!window.AndroidBridge || !window.AndroidBridge.verifyMediaAsync) {
        return resolve({ ok: false, finalUrl: url, sizeStr: "", mime: "" });
      }
      const id = "v_" + (++seq) + "_" + Date.now();
      const timer = setTimeout(function() {
        if (vPending[id]) {
          delete vPending[id];
          resolve({ ok: false, finalUrl: url, sizeStr: "", mime: "" });
        }
      }, ms || 5800);
      vPending[id] = function(res) {
        clearTimeout(timer);
        resolve(res || { ok: false });
      };
      window.AndroidBridge.verifyMediaAsync(id, url, ref || "");
    });
  }

  function cGet(k, ttl) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "null");
      if (v && (Date.now() - v.t) < ttl) return v.d;
    } catch (_) {}
    return null;
  }

  function cSet(k, d) {
    try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), d: d })); } catch (_) {}
  }

  function cleanT(s) {
    return String(s || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;|&#038;/g, "&")
      .replace(/&#8211;|&#8212;/g, "-")
      .replace(/&#8217;|&#x27;/g, "'")
      .replace(/\s*[–—|-]\s*HDHub4u.*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normPostUrl(u) {
    return String(u || "").trim().replace(/^https?:\/\/[^/]*hdhub4u[^/]*/i, BASE).replace(/\/+$/, "") + "/";
  }

  function mkJson(obj) {
    return new Response(JSON.stringify(obj), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  }

  function imgBaseName(u) {
    try { return (u || "").split("?")[0].split("/").pop().toLowerCase(); } catch (_) { return ""; }
  }

  function rot13(s) {
    return String(s || "").replace(/[a-zA-Z]/g, function(c) {
      return String.fromCharCode((c <= "Z" ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26);
    });
  }

  function safeAtob(s) {
    try {
      const clean = String(s || "").replace(/[^A-Za-z0-9+/=_-]/g, "").replace(/-/g, "+").replace(/_/g, "/");
      const pad = clean.length % 4 ? clean + "=".repeat(4 - (clean.length % 4)) : clean;
      return atob(pad);
    } catch (_) { return ""; }
  }

  function unsealPa4u(val, key) {
    try {
      const k = key || "pa4u-stream-seal-v1";
      const raw = safeAtob(val);
      if (!raw) return "";
      let out = "";
      for (let i = 0; i < raw.length; i++) {
        out += String.fromCharCode(raw.charCodeAt(i) ^ k.charCodeAt(i % k.length));
      }
      if (/^https?:\/\//i.test(out.trim())) return out.trim();
      const rev = out.split("").reverse().join("").trim();
      if (/^https?:\/\//i.test(rev)) return rev;
    } catch (_) {}
    return "";
  }

  function decodeGadgetsToken(html) {
    try {
      const m = html.match(/s\s*\(\s*['"]o['"]\s*,\s*['"]([^'"]{16,})['"]/i);
      if (!m) return "";
      let step1 = safeAtob(m[1]);
      if (!step1) return "";
      let step2 = safeAtob(step1);
      for (const c of [step1, step2, rot13(step1), rot13(step2)]) {
        if (!c) continue;
        if (/^https?:\/\//i.test(c.trim())) return c.trim();
        let dec = safeAtob(c);
        for (const s of [c, dec, rot13(dec)]) {
          if (!s) continue;
          const hm = s.match(/https?:\/\/[^\s"'<>\\]+/i);
          if (hm && !/gadgetsweb|taazabull/i.test(hm[0])) return hm[0];
          if (s.trim().startsWith("{")) {
            try {
              const obj = JSON.parse(s);
              if (obj && obj.o) {
                const u = safeAtob(obj.o) || obj.o;
                if (/^https?:\/\//i.test(u)) return u.trim();
              }
            } catch (_) {}
          }
        }
      }
    } catch (_) {}
    return "";
  }

  function decodeB64ParamUrl(u) {
    try {
      const parsed = new URL(u);
      for (const k of ["r", "id", "url", "link"]) {
        const v = parsed.searchParams.get(k);
        if (v && v.length >= 16) {
          const dec = safeAtob(v);
          if (/^https?:\/\//i.test(dec.trim())) return dec.trim();
        }
      }
    } catch (_) {}
    return "";
  }

  function parseCards(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    let nodes = doc.querySelectorAll("li.thumb");
    if (!nodes.length) nodes = doc.querySelectorAll("article, figure");
    const out = [], seen = new Set();
    nodes.forEach(function(el) {
      const a = el.querySelector("a[href]");
      if (!a) return;
      let href = (a.getAttribute("href") || "").trim();
      if (!href) return;
      if (href.startsWith("/")) href = BASE + href;
      if (!href.startsWith("http")) return;
      href = href.replace(/^https?:\/\/[^/]*hdhub4u[^/]*/i, BASE);
      if (/\/(category|tag|page)\//i.test(href) || seen.has(href)) return;
      const imgEl = el.querySelector("img");
      let img = "";
      if (imgEl) img = (imgEl.getAttribute("data-src") || imgEl.getAttribute("data-lazy-src") || imgEl.getAttribute("src") || "").trim();
      const tEl = el.querySelector("p, figcaption, h1, h2, h3, h4");
      let title = cleanT((tEl ? tEl.textContent : "") || (imgEl ? imgEl.getAttribute("alt") : "") || a.getAttribute("title") || "");
      if (title.length < 2) return;
      seen.add(href);
      out.push({ title: title, badge: "", img: img, url: href });
    });
    return out;
  }

  function detectQuality(str) {
    if (/\b(?:2160p|4k)\b/i.test(str)) return "4K";
    if (/\b1080p\b/i.test(str)) return "1080p";
    if (/\b720p\b/i.test(str)) return "720p";
    if (/\b480p\b/i.test(str)) return "480p";
    return "";
  }

  function detectSize(str) {
    const m = String(str || "").match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i);
    return m ? m[1].replace(/\s+/g, " ").toUpperCase() : "";
  }

  function detectEpisode(str) {
    const m = String(str || "").match(/\b(?:episode|ep)\s*[-:#]?\s*(\d{1,3})\b/i);
    return m ? parseInt(m[1], 10) : 0;
  }

  function buildExtraTags(combo, quality, epNum, aText) {
    const tags = [];
    if (epNum > 0 && !/^EP\s/i.test(quality)) tags.push("EP " + epNum);
    if (/\b10bit\b/i.test(combo)) tags.push("10Bit");
    if (/\bhevc|x265\b/i.test(combo)) tags.push("HEVC");
    else if (/\bx264\b/i.test(combo)) tags.push("x264");
    if (/\bzip|pack|complete\b/i.test(combo)) tags.push("Pack");
    if (/\bhindi\b/i.test(combo) && /\benglish|dual\b/i.test(combo)) tags.push("Dual Audio");
    else if (/\bhindi\b/i.test(combo)) tags.push("Hindi");
    let extra = tags.join(" • ");
    if (!extra && aText && aText.toLowerCase() !== quality.toLowerCase() && !/^(download|watch|links?)$/i.test(aText)) {
      extra = aText.slice(0, 36);
    }
    return extra;
  }

  // Linear DOM Walk Parser: accurately tracks 480p / 720p / 1080p / 4K and EP 1..N headings
  function parseMoviePage(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const h1 = doc.querySelector("h1.page-title, h1.entry-title, h1, title");
    const title = cleanT(h1 ? h1.textContent : "Movie");
    const og = doc.querySelector('meta[property="og:image"]');
    let poster = og ? (og.getAttribute("content") || "").trim() : "";
    const imdbM = html.match(/imdb\.com\/title\/(tt\d{6,9})/i) || html.match(/\b(tt\d{7,9})\b/);
    const imdb = imdbM ? imdbM[1] : "";

    const rawBody = doc.querySelector(".page-body, .entry-content, .post-content, .single-post-content, article") || doc.body;
    const body = rawBody.cloneNode(true);
    body.querySelectorAll("li.thumb, .related, .related-posts, .yarpp-related, .recent-movies, aside, footer, header, nav, .sidebar, .comments, script, style").forEach(function(el) {
      el.remove();
    });

    const screenshots = [];
    const seenImg = new Set();
    const posterFile = imgBaseName(poster);
    const badImgRe = /(whatsapp|wa\.me|join|telegram|t\.me|channel|banner|promo|ads|logo|icon|avatar|emoji|imdb|rating|button|gif|badge|how-to|download-now|subscribe|follow|tmdb\.org\/t\/p\/w2|tmdb\.org\/t\/p\/w3)/i;

    body.querySelectorAll("img").forEach(function(im) {
      const src = (im.getAttribute("data-src") || im.getAttribute("data-lazy-src") || im.getAttribute("src") || "").trim();
      if (!src || !src.startsWith("http") || seenImg.has(src)) return;
      const alt = (im.getAttribute("alt") || "") + " " + (im.getAttribute("class") || "");
      const parentA = im.closest ? im.closest("a") : null;
      const pHref = parentA ? (parentA.getAttribute("href") || "") : "";
      if (badImgRe.test(src) || badImgRe.test(alt) || badImgRe.test(pHref)) return;
      if (pHref && /hdhub4u/i.test(pHref) && !/\.(jpg|jpeg|png|webp)(\?|$)/i.test(pHref)) return;
      const fname = imgBaseName(src);
      if (poster && (src === poster || (posterFile && fname === posterFile))) return;
      seenImg.add(src);
      if (!poster) poster = src;
      else if (screenshots.length < 6) screenshots.push(src);
    });

    const links = [];
    const seenL = new Set();
    const hostRe = /(hubcloud|hubcdn|hubdrive|hblinks|gdflix|gdtot|filepress|pixeldrain|gadgetsweb|taazabull|crypto|vcloud|fastdl|drive\.|gofile|stream|watch|download|hdstream)/i;

    let ctxQ = "", ctxSz = "", ctxEp = 0, ctxRaw = "";
    const elements = body.querySelectorAll("h1, h2, h3, h4, h5, h6, p, div, li, a");
    elements.forEach(function(el) {
      const tag = (el.tagName || "").toUpperCase();
      if (tag !== "A") {
        // Only update heading context from leaf-ish blocks (not giant wrapper divs)
        const ownTxt = cleanT(el.textContent || "");
        if (ownTxt.length >= 3 && ownTxt.length <= 180) {
          const q = detectQuality(ownTxt);
          const ep = detectEpisode(ownTxt);
          if (q) {
            ctxQ = q;
            ctxSz = detectSize(ownTxt) || ctxSz;
            ctxRaw = ownTxt;
          }
          if (ep > 0) {
            ctxEp = ep;
            if (!q) ctxSz = detectSize(ownTxt) || "";
            ctxRaw = ownTxt;
          }
        }
        return;
      }

      const href = (el.getAttribute("href") || "").trim().replace(/&amp;/g, "&");
      if (!href || !href.startsWith("http") || seenL.has(href)) return;
      if (/hdhub4u|t\.me|telegram|whatsapp|wa\.me|facebook|twitter|instagram|imdb\.com|youtube\.com|youtu\.be|mailto:|#/i.test(href)) return;

      const aText = cleanT(el.textContent || "");
      const parentT = el.parentElement ? cleanT(el.parentElement.textContent || "") : "";
      const safeParent = parentT.length <= 160 ? parentT : "";
      const combo = [aText, safeParent, ctxRaw].filter(Boolean).join(" | ");
      if (!hostRe.test(href) && !/(480p|720p|1080p|2160p|4k|episode|ep\s*\d|download|watch|pack|season|hubcloud|drive)/i.test(combo)) return;

      seenL.add(href);
      const localQ = detectQuality(aText + " " + safeParent);
      const localEp = detectEpisode(aText + " " + safeParent);
      const localSz = detectSize(aText + " " + safeParent);

      const epNum = localEp || ctxEp;
      let quality = localQ || (localEp ? ("EP " + localEp) : "") || ctxQ || (epNum ? ("EP " + epNum) : "");
      if (!quality) quality = /\b(?:zip|pack|complete|season)\b/i.test(combo) ? "Pack" : (aText || "Download").slice(0, 22);

      const size = localSz || ctxSz || "";
      const extra = buildExtraTags(combo, quality, epNum, aText);
      const label = (quality + (extra ? " • " + extra : "")).slice(0, 72);

      links.push({
        quality: quality,
        ep: epNum,
        label: label,
        title: label,
        extra: extra,
        size: size,
        url: href
      });
    });

    return { title: title, poster: poster, source: pageUrl, imdb: imdb, imdb_id: imdb, screenshots: screenshots, links: links };
  }

  async function fetchMovieNative(mvUrl, isBg) {
    const target = normPostUrl(mvUrl);
    const ck = "holo_m_v9_" + target.slice(-80);
    const cached = cGet(ck, 1800000);
    if (cached && ((cached.links && cached.links.length) || cached.poster)) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const nr = await nativeGet(target, BASE + "/", 7000, isBg);
        if (nr.ok && nr.text) {
          const parsed = parseMoviePage(nr.text, target);
          if (parsed.links.length > 0 || parsed.poster) {
            cSet(ck, parsed);
            return parsed;
          }
        }
      } catch (_) {}
      finally { delete inflight[ck]; }
      return null;
    })();
    return inflight[ck];
  }

  function hostPriority(u) {
    if (/hubcloud|gamerxyt/i.test(u)) return 1;
    if (/pixeldrain/i.test(u)) return 2;
    if (/hblinks/i.test(u)) return 3;
    if (/hubcdn|vcloud/i.test(u)) return 4;
    if (/gadgetsweb|taazabull/i.test(u)) return 5;
    if (/hubdrive|gdflix/i.test(u)) return 6;
    return 9;
  }

  function serverKind(u, tx) {
    const s = (u + " " + (tx || "")).toLowerCase();
    if (/pixeldrain/.test(s)) return { key: "pd", label: "Pixeldrain Direct" };
    if (/fsl|gigabytes|fcdn/.test(s)) return { key: "fsl", label: "FSL Direct" };
    if (/googleusercontent/.test(s)) return { key: "goog", label: "Google Direct" };
    if (/r2\.dev|workers\.dev|10gbps|gpdl|hubcdn|cdn/.test(s)) return { key: "r2", label: "10Gbps Direct" };
    return { key: "dir", label: "Direct Server" };
  }

  async function verifyAndFilterCandidates(rawCands, ref) {
    const uniq = [], seenRaw = new Set();
    const junkRe = /(buzzheavier|buzzserver|zipdisk|t\.me|telegram|whatsapp|hdhub4u|instagram|facebook|youtube|short\.|ouo\.|gplinks|v2links|ads|trailer|sample|\.js($|\?)|\.css($|\?)|\.png($|\?)|\.jpg($|\?)|\.webp($|\?))/i;
    for (const c of rawCands) {
      let u = String(c.url || "").replace(/&amp;/g, "&").trim();
      if (!u.startsWith("http") || junkRe.test(u)) continue;
      const pdm = u.match(/https?:\/\/pixeldrain\.(?:com|dev)\/u\/([A-Za-z0-9_-]+)/i);
      if (pdm) u = "https://pixeldrain.dev/api/file/" + pdm[1] + "?download";
      if (seenRaw.has(u)) continue;
      seenRaw.add(u);
      uniq.push({ url: u, tx: c.tx || "" });
      if (uniq.length >= 6) break;
    }
    if (!uniq.length) return [];

    const probed = await Promise.all(uniq.map(async function(c) {
      const v = await verifyMedia(c.url, ref || "", 5200);
      return { cand: c, v: v };
    }));

    const out = [], seenFinal = new Set(), seenKind = new Set();
    for (const item of probed) {
      if (!item.v || !item.v.ok || !item.v.finalUrl) continue;
      const fu = item.v.finalUrl;
      if (seenFinal.has(fu)) continue;
      const sk = serverKind(fu, item.cand.tx);
      if (seenKind.has(sk.key)) continue;
      seenFinal.add(fu);
      seenKind.add(sk.key);
      const lbl = sk.label + (item.v.sizeStr ? (" • " + item.v.sizeStr) : "");
      out.push({ label: lbl, name: lbl, url: fu, size: item.v.sizeStr || "" });
      if (out.length >= 3) break;
    }
    return out;
  }

  async function resolveNativeVerified(startUrl, depth) {
    const d = depth || 0;
    const t0 = Date.now();
    let cur = String(startUrl || "").replace(/&amp;/g, "&").trim();
    const b64u = decodeB64ParamUrl(cur);
    if (b64u) cur = b64u;
    let bestRef = cur;

    for (let hop = 0; hop < 6; hop++) {
      if (Date.now() - t0 > 8500) break;

      if (/\.(mp4|mkv|zip)(\?|$)/i.test(cur) || /googleusercontent\.com|pixeldrain\.(?:com|dev)\/(?:api\/file|u\/)|r2\.dev|fsl\.gigabytes|workers\.dev\/dl/i.test(cur)) {
        return await verifyAndFilterCandidates([{ url: cur, tx: "Direct" }], bestRef);
      }

      let nr = await nativeGet(cur, bestRef, 4500, false);
      if (!nr.ok || !nr.text) break;
      let html = nr.text;
      let fUrl = nr.finalUrl || cur;
      bestRef = fUrl;

      if (/location\.reload|document\.cookie/i.test(html) && html.length < 15000 && !/hubcloud\.php|pixeldrain|googleusercontent/i.test(html)) {
        const nr2 = await nativeGet(fUrl, fUrl, 4000, false);
        if (nr2.ok && nr2.text) { html = nr2.text; fUrl = nr2.finalUrl || fUrl; bestRef = fUrl; }
      }

      // Special multi-host fan-out for hblinks pages (try top 2 hosts in parallel!)
      if (d === 0 && /hblinks\./i.test(fUrl)) {
        const hbLinks = [];
        const seenHb = new Set();
        const matches = html.match(/https?:\/\/(?:hubcloud|vcloud|hubcdn|pixeldrain|hubdrive|gdflix)\.[a-z0-9.-]+\/[^\s"'<>]+/gi) || [];
        matches.forEach(function(u) {
          const cu = u.replace(/&amp;/g, "&").trim();
          if (!seenHb.has(cu) && !/telegram|whatsapp/i.test(cu)) { seenHb.add(cu); hbLinks.push(cu); }
        });
        hbLinks.sort(function(a, b) { return hostPriority(a) - hostPriority(b); });
        if (hbLinks.length > 0) {
          const raceRes = await Promise.all(hbLinks.slice(0, 2).map(function(u) {
            return resolveNativeVerified(u, 1);
          }));
          const merged = [], seenM = new Set();
          raceRes.forEach(function(arr) {
            (arr || []).forEach(function(m) {
              if (m && m.url && !seenM.has(m.url)) { seenM.add(m.url); merged.push(m); }
            });
          });
          if (merged.length > 0) return merged.slice(0, 3);
        }
      }

      const rawCands = [];

      if (/gamerxyt|hubcloud\.php/i.test(fUrl) || /fsl\s*server|pixelserver|10gbps|download\s*file/i.test(html)) {
        try {
          const pdoc = new DOMParser().parseFromString(html, "text/html");
          pdoc.querySelectorAll("a[href]").forEach(function(a) {
            const h = (a.getAttribute("href") || "").trim().replace(/&amp;/g, "&");
            const tx = cleanT(a.textContent || "");
            if (!h || !h.startsWith("http")) return;
            if (/buzz|zipdisk|telegram|t\.me|whatsapp|hdhub4u|gamerxyt|hubcloud\.php|javascript:|#/i.test(h + " " + tx)) return;
            if (/fsl|pixeldrain|googleusercontent|r2\.dev|workers\.dev|gpdl|cdn|dl\.|drive/i.test(h) || /(fsl|pixel|10gbps|direct|download\s*file|cloud)/i.test(tx)) {
              rawCands.push({ url: h, tx: tx });
            }
          });
        } catch (_) {}
      }

      const directRe = /https?:\/\/(?:video-downloads\.googleusercontent\.com|[^\s"'<>]+?\.r2\.dev\/[^\s"'<>]+|[^\s"'<>]*fsl[^\s"'<>]+|pixeldrain\.(?:com|dev)\/(?:api\/file|u)\/[A-Za-z0-9_-]+|[^\s"'<>]+?\.(?:mp4|mkv|zip)(?:\?[^\s"'<>]*)?)[^\s"'<>]*/gi;
      (html.match(directRe) || []).forEach(function(u) { rawCands.push({ url: u, tx: "" }); });

      if (rawCands.length > 0) {
        const verified = await verifyAndFilterCandidates(rawCands, bestRef);
        if (verified.length > 0) return verified;

        if (Date.now() - t0 < 7800) {
          const unwrapped = [];
          await Promise.all(rawCands.slice(0, 3).map(async function(c) {
            const r2 = await nativeGet(c.url, bestRef, 3200, false);
            if (!r2.ok || !r2.text) return;
            const m2 = r2.text.match(/https?:\/\/(?:video-downloads\.googleusercontent\.com|[^\s"'<>]+?\.r2\.dev\/[^\s"'<>]+|[^\s"'<>]*fsl[^\s"'<>]+|pixeldrain\.(?:com|dev)\/api\/file\/[A-Za-z0-9_-]+|[^\s"'<>]+?\.(?:mp4|mkv|zip)(?:\?[^\s"'<>]*)?)[^\s"'<>]*/gi) || [];
            m2.forEach(function(u) { unwrapped.push({ url: u, tx: c.tx }); });
            const vm = r2.text.match(/(?:var\s+(?:url|reurl|link)|location\.href)\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
            if (vm) unwrapped.push({ url: vm[1], tx: c.tx });
          }));
          if (unwrapped.length) {
            const v2 = await verifyAndFilterCandidates(unwrapped, bestRef);
            if (v2.length > 0) return v2;
          }
        }
        return [];
      }

      const gNext = decodeGadgetsToken(html);
      if (gNext && gNext !== cur && gNext !== fUrl) {
        cur = gNext;
        bestRef = cur;
        continue;
      }

      let nxt = "";
      const reList = [
        /https?:\/\/gamerxyt\.com\/hubcloud\.php[^\s"'<>]+/i,
        /https?:\/\/[^\s"'<>]*hubcloud\.[a-z]+\/[^\s"'<>]*(?:hubcloud\.php|drive|video)[^\s"'<>]*/i,
        /https?:\/\/(?:hubcloud|vcloud|hubcdn)\.[a-z]+\/[^\s"'<>]+/i,
        /https?:\/\/hblinks\.[a-z]+\/[^\s"'<>]+/i,
        /https?:\/\/(?:hubdrive|gdflix)\.[a-z]+\/[^\s"'<>]+/i,
        /var\s+(?:url|reurl|link)\s*=\s*['"](https?:\/\/[^'"]+)['"]/i,
        /location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i,
        /content=["']\d+;\s*url=(https?:\/\/[^"']+)["']/i,
      ];
      for (const rx of reList) {
        const m = html.match(rx);
        if (m) {
          const cand = (m[1] || m[0]).replace(/&amp;/g, "&").trim();
          if (cand && cand !== cur && cand !== fUrl && !/hdhub4u|t\.me|telegram|whatsapp/i.test(cand)) {
            nxt = cand;
            break;
          }
        }
      }
      if (nxt) {
        cur = nxt;
        bestRef = cur;
        continue;
      }
      break;
    }

    return [];
  }

  function withCap(promise, ms, fallbackVal) {
    return Promise.race([
      promise,
      new Promise(function(resolve) { setTimeout(function() { resolve(fallbackVal); }, ms); })
    ]);
  }

  // ---- Phone-Side Online Watch Resolver (hdplay4u.tv + Cinemeta + 127.0.0.1 Proxy) ----
  async function findImdbViaCinemeta(title, isSeries) {
    try {
      const cleanName = cleanT(title)
        .replace(/\(?\b(?:19|20)\d{2}\b\)?/g, "")
        .replace(/\b(?:season\s*\d+|s\d+|hindi|english|dual\s*audio|web-?dl|bluray|ds4k|4k|1080p|720p|480p|full\s*movie|all\s*episodes|hevc|x264|10bit).*$/i, "")
        .replace(/[:|[\]()]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleanName.length < 2) return "";
      const types = isSeries ? ["series", "movie"] : ["movie", "series"];
      for (const mt of types) {
        const u = "https://v3-cinemeta.strem.io/catalog/" + mt + "/top/search=" + encodeURIComponent(cleanName) + ".json";
        const nr = await nativeGet(u, "", 4500, false);
        if (nr.ok && nr.text) {
          try {
            const j = JSON.parse(nr.text);
            const metas = Array.isArray(j && j.metas) ? j.metas : [];
            if (metas.length && metas[0].imdb_id) return metas[0].imdb_id;
            if (metas.length && metas[0].id && /^tt\d+/.test(metas[0].id)) return metas[0].id;
          } catch (_) {}
        }
      }
    } catch (_) {}
    return "";
  }

  function extractM3u8FromHdplayHtml(html) {
    if (!html) return "";
    // 1. Direct m3u8 / master.txt / playlist URLs
    const directM = html.match(/https?:\/\/[^\s"'<>\\]+?(?:\.m3u8|master\.txt|playlist\.m3u8)[^\s"'<>\\]*/i);
    if (directM) return directM[0].replace(/\\\//g, "/").replace(/&amp;/g, "&");

    // 2. Sealed stream token (unseal)
    const sealM = html.match(/(?:unseal|video_url|m3u8_url|stream_url|file)\s*(?:\(|[:=])\s*['"]([A-Za-z0-9+/=_-]{24,})['"]/i);
    if (sealM) {
      const un = unsealPa4u(sealM[1], "pa4u-stream-seal-v1");
      if (un) return un;
      const plain = safeAtob(sealM[1]);
      if (/^https?:\/\//i.test(plain.trim())) return plain.trim();
    }

    // 3. JSON streams/sources field
    const srcM = html.match(/["'](?:m3u8_url|video_url|file|source|url)["']\s*:\s*["'](https?:\\?\/\\?\/[^"']+)["']/i);
    if (srcM) {
      const u = srcM[1].replace(/\\\//g, "/").replace(/&amp;/g, "&");
      if (/m3u8|master|stream|hls|cdn|video/i.test(u) && !/hdplay4u\.tv\/(?:watch|movie|series)/i.test(u)) return u;
    }
    return "";
  }

  async function resolveOnlineWatchNative(title, raw, imdbIn, sIn, eIn) {
    const proxyBase = (window.AndroidBridge && window.AndroidBridge.getProxyBase) ? window.AndroidBridge.getProxyBase() : "";
    if (!proxyBase) return null;

    const fullText = (title || "") + " " + (raw || "");
    const isSeries = Boolean(sIn || eIn || /\b(?:season\s*\d+|s0?\d+|series|all\s*episodes|episode\s*\d+)\b/i.test(fullText));
    const season = parseInt(sIn || (fullText.match(/\b(?:season|s)\s*0?(\d{1,2})\b/i) || [])[1] || "1", 10) || 1;
    const episode = parseInt(eIn || "1", 10) || 1;

    let imdb = (imdbIn || "").trim();
    if (!/^tt\d{6,9}$/i.test(imdb)) {
      imdb = await findImdbViaCinemeta(title || raw || "", isSeries);
    }
    if (!imdb) return null;

    const si = String(season).padStart(2, "0");
    const ei = String(episode).padStart(2, "0");
    const cands = isSeries ? [
      HP_BASE + "/series/" + imdb + "/s-" + si + "/ep-" + ei,
      HP_BASE + "/series/" + imdb + "/s-" + season + "/ep-" + episode,
      HP_BASE + "/watch/" + imdb + "/s-" + si + "/ep-" + ei,
      HP_BASE + "/watch/" + imdb + "?s=" + season + "&e=" + episode
    ] : [
      HP_BASE + "/watch/" + imdb,
      HP_BASE + "/movie/" + imdb
    ];

    // Race first 2 candidate URLs in parallel on phone!
    const pages = await Promise.all(cands.slice(0, 2).map(function(u) {
      return nativeGet(u, HP_BASE + "/", 5500, false);
    }));
    for (const p of pages) {
      if (p.ok && p.text) {
        const m3u8 = extractM3u8FromHdplayHtml(p.text);
        if (m3u8) {
          const proxyUrl = proxyBase + "/hls?u=" + encodeURIComponent(m3u8) + "&ref=" + encodeURIComponent(HP_BASE + "/");
          return {
            found: true,
            ok: true,
            title: title || raw || "HOLO TV",
            imdb_id: imdb,
            is_series: isSeries,
            season: isSeries ? season : null,
            episode: isSeries ? episode : null,
            m3u8_proxy: proxyUrl
          };
        }
      }
    }
    return null;
  }

  async function verifyTopNative(mvUrl) {
    const target = normPostUrl(mvUrl);
    const ck = "holo_vt_v9_" + target.slice(-80);
    const cached = cGet(ck, 1800000);
    if (cached && cached.top_links && cached.top_links.length) return cached;
    if (inflight[ck]) return inflight[ck];

    inflight[ck] = (async function() {
      try {
        const parsed = await fetchMovieNative(target, false);
        const all = (parsed && Array.isArray(parsed.links)) ? parsed.links : [];
        if (!all.length) return { top_links: [], backup_links: [], removed_dead: 0 };

        const chosenIdx = new Set();
        const buckets = [];

        // Check if this page is primarily Episode-by-Episode (like Dark S1 EP 1..7)
        const epMap = {};
        all.forEach(function(lk, idx) {
          if (lk.ep > 0) {
            if (!epMap[lk.ep]) epMap[lk.ep] = [];
            epMap[lk.ep].push({ lk: lk, idx: idx, sc: hostPriority(lk.url) });
          }
        });
        const epNums = Object.keys(epMap).map(Number).sort(function(a, b) { return a - b; });

        // Standard quality buckets (480p, 720p, 1080p, 4K)
        const stdQualities = ["480p", "720p", "1080p", "4K"];
        if (epNums.length >= 3) {
          // Episode series: include up to 10 episodes (all available episodes!)
          epNums.slice(0, 10).forEach(function(ep) {
            const list = epMap[ep].sort(function(a, b) { return a.sc - b.sc; });
            const pick = list.slice(0, 2);
            pick.forEach(function(p) { chosenIdx.add(p.idx); });
            buckets.push({
              titleOverride: "EP " + ep,
              cands: pick.map(function(p) { return p.lk; })
            });
          });
        } else {
          // Movie / Season Pack: get ALL 4 qualities (480p, 720p, 1080p, 4K), 3 hosts per quality
          for (const qKey of stdQualities) {
            const matches = [];
            all.forEach(function(lk, idx) {
              if (!chosenIdx.has(idx) && String(lk.quality || "").toLowerCase() === qKey.toLowerCase()) {
                matches.push({ lk: lk, idx: idx, sc: hostPriority(lk.url) });
              }
            });
            matches.sort(function(a, b) { return a.sc - b.sc; });
            if (matches.length) {
              const pick = matches.slice(0, 3);
              pick.forEach(function(p) { chosenIdx.add(p.idx); });
              buckets.push({
                titleOverride: qKey,
                cands: pick.map(function(p) { return p.lk; })
              });
            }
          }
          // Fill if fewer than 3 buckets found
          if (buckets.length < 3) {
            for (let i = 0; i < all.length && buckets.length < 5; i++) {
              if (!chosenIdx.has(i)) {
                chosenIdx.add(i);
                buckets.push({ titleOverride: "", cands: [all[i]] });
              }
            }
          }
        }

        const backup_links = all.filter(function(_, idx) { return !chosenIdx.has(idx); });
        let removed_dead = 0;

        // PARALLEL RACING: race all buckets AND all candidate hosts inside each bucket simultaneously!
        const resolvedList = await Promise.all(buckets.map(async function(bk) {
          const hostResults = await Promise.all(bk.cands.map(function(lk) {
            return withCap(resolveNativeVerified(lk.url, 0), 9000, []).then(function(ms) {
              return { lk: lk, mirrors: ms || [] };
            });
          }));

          const mergedMirrors = [], seenU = new Set(), seenKind = new Set();
          let winnerLk = bk.cands[0];
          for (const hr of hostResults) {
            if (hr.mirrors.length > 0) {
              if (mergedMirrors.length === 0) winnerLk = hr.lk;
              for (const m of hr.mirrors) {
                const k = (m.label || "").split("•")[0].trim();
                if (!seenU.has(m.url) && !seenKind.has(k)) {
                  seenU.add(m.url);
                  seenKind.add(k);
                  mergedMirrors.push(m);
                  if (mergedMirrors.length >= 3) break;
                }
              }
            } else {
              removed_dead++;
            }
            if (mergedMirrors.length >= 3) break;
          }

          if (!mergedMirrors.length) return null;
          const bestSz = winnerLk.size || (mergedMirrors[0] && mergedMirrors[0].size) || "";
          const qLbl = bk.titleOverride || winnerLk.quality || winnerLk.label || "Download";
          return {
            quality: qLbl,
            label: winnerLk.label || qLbl,
            extra: winnerLk.extra || "",
            size: bestSz,
            url: winnerLk.url,
            mirrors: mergedMirrors
          };
        }));

        const top_links = resolvedList.filter(Boolean);
        const resObj = { top_links: top_links, backup_links: backup_links, removed_dead: removed_dead };
        if (top_links.length) cSet(ck, resObj);
        return resObj;
      } catch (_) {
        return { top_links: [], backup_links: [], removed_dead: 0 };
      } finally {
        delete inflight[ck];
      }
    })();
    return inflight[ck];
  }

  async function fetchLivePage(pg, isBg) {
    const ck = "holo_p_v9_" + pg;
    const cached = cGet(ck, 600000);
    if (cached && cached.length >= 10) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const u = pg <= 1 ? (BASE + "/") : (BASE + "/page/" + pg + "/");
        const nr = await nativeGet(u, BASE + "/", 7500, isBg);
        if (nr.ok && nr.text) {
          const items = parseCards(nr.text);
          if (items.length) {
            cSet(ck, items);
            return items;
          }
        }
      } catch (_) {}
      finally { delete inflight[ck]; }
      return [];
    })();
    return inflight[ck];
  }

  function bgPreload(pg, items) {
    if (pg < 12) {
      setTimeout(function() { fetchLivePage(pg + 1, true).catch(function(){}); }, 400);
    }
    if (Array.isArray(items) && items.length) {
      items.slice(0, 4).forEach(function(it, idx) {
        if (it.img) { try { var im = new Image(); im.src = it.img; } catch (_) {} }
        if (it.url) {
          setTimeout(function() { fetchMovieNative(it.url, true).catch(function(){}); }, 600 + idx * 300);
        }
      });
    }
  }

  setTimeout(function() {
    rebrandUI();
    try {
      const inp = document.querySelector('input[type="search"], input[type="text"], #searchInput, #q');
      const btn = Array.from(document.querySelectorAll("button")).find(function(b) { return /search/i.test(b.textContent || ""); });
      if (inp && btn && !inp.__holoLive) {
        inp.__holoLive = true;
        let t = null;
        inp.addEventListener("input", function() {
          clearTimeout(t);
          const v = (inp.value || "").trim();
          if (v.length >= 3) t = setTimeout(function() { btn.click(); }, 450);
        });
      }
    } catch (_) {}
  }, 1200);

  window.fetch = async function(input, init) {
    const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
    try {
      const u = new URL(rawUrl, location.origin);

      if (u.pathname === "/api/search") {
        const q = (u.searchParams.get("q") || "").trim();
        if (q.length < 2) return mkJson({ q: q, items: [] });
        const ck = "holo_s_v9_" + q.toLowerCase();
        const cached = cGet(ck, 600000);
        if (cached && cached.length) return mkJson({ q: q, items: cached });
        const su = SRCH + "?q=" + encodeURIComponent(q) + "&query_by=post_title&sort_by=sort_by_date:desc&limit=24&highlight_fields=none&use_cache=true&page=1";
        const nr = await nativeGet(su, BASE + "/", 7500, false);
        if (nr.ok && nr.text) {
          try {
            const d = JSON.parse(nr.text);
            const hits = Array.isArray(d && d.hits) ? d.hits : [];
            const items = [], seen = new Set();
            for (const h of hits) {
              const doc = h.document || h || {};
              const title = cleanT(doc.post_title || doc.title || "");
              let link = String(doc.permalink || doc.url || "").trim();
              if (!title || !link) continue;
              if (link.startsWith("/")) link = BASE + link;
              else if (!link.startsWith("http")) link = BASE + "/" + link.replace(/^\/+/, "");
              link = link.replace(/^https?:\/\/[^/]*hdhub4u[^/]*/i, BASE);
              if (seen.has(link)) continue;
              seen.add(link);
              items.push({ title: title, badge: "", img: String(doc.post_thumbnail || doc.img || "").trim(), url: link });
            }
            if (items.length) {
              cSet(ck, items);
              items.slice(0, 3).forEach(function(it, idx) {
                setTimeout(function() { fetchMovieNative(it.url, true).catch(function(){}); }, 400 + idx * 250);
              });
            }
            return mkJson({ q: q, items: items });
          } catch (_) {}
        }
        return mkJson({ q: q, items: [] });
      }

      if (u.pathname === "/api/latest") {
        const pg = Math.max(1, parseInt(u.searchParams.get("page") || "1", 10) || 1);
        const ck = "holo_p_v9_" + pg;
        const cached = cGet(ck, 600000);
        if (cached && cached.length >= 10) {
          bgPreload(pg, cached);
          return mkJson({ page: pg, items: cached });
        }
        const live = await fetchLivePage(pg, false);
        if (live.length) {
          bgPreload(pg, live);
          return mkJson({ page: pg, items: live });
        }
      }

      if (u.pathname === "/api/movie") {
        const mv = (u.searchParams.get("url") || "").trim();
        if (mv.startsWith("http")) {
          const parsed = await fetchMovieNative(mv, false);
          if (parsed) return mkJson(parsed);
        }
        return mkJson({ title: "Movie", poster: "", source: mv, imdb: "", screenshots: [], links: [] });
      }

      if (u.pathname === "/api/verify_top") {
        const mv = (u.searchParams.get("url") || "").trim();
        if (mv.startsWith("http")) {
          const vt = await verifyTopNative(mv);
          return mkJson(vt);
        }
        return mkJson({ top_links: [], backup_links: [], removed_dead: 0 });
      }

      if (u.pathname === "/api/resolve") {
        const ru = (u.searchParams.get("url") || "").trim();
        if (!ru.startsWith("http")) return mkJson({ mirrors: [] });
        const ck = "holo_r_v9_" + ru.slice(-80);
        const cached = cGet(ck, 1200000);
        if (cached && cached.length) return mkJson({ mirrors: cached });
        const mirrors = await withCap(resolveNativeVerified(ru, 0), 9500, []);
        if (mirrors.length) cSet(ck, mirrors);
        return mkJson({ mirrors: mirrors });
      }

      // Phone-side Online Watch (/api/hp_resolve) -> 127.0.0.1 Localhost HLS Proxy (0% CF bandwidth!)
      if (u.pathname === "/api/hp_resolve") {
        const title = u.searchParams.get("title") || "";
        const raw = u.searchParams.get("raw") || "";
        const imdb = u.searchParams.get("imdb") || "";
        const s = u.searchParams.get("s") || "";
        const e = u.searchParams.get("e") || "";
        const ck = "holo_hp_v9_" + (imdb || title).toLowerCase().slice(0, 60) + "_" + s + "_" + e;
        const cached = cGet(ck, 900000);
        if (cached && cached.found && cached.m3u8_proxy) return mkJson(cached);

        const nativeRes = await withCap(resolveOnlineWatchNative(title, raw, imdb, s, e), 8000, null);
        if (nativeRes && nativeRes.found && nativeRes.m3u8_proxy) {
          cSet(ck, nativeRes);
          return mkJson(nativeRes);
        }
        // Fallback to Worker (capped at 10s so spinner never hangs forever)
        const ctrl = new AbortController();
        const tid = setTimeout(function() { ctrl.abort(); }, 10000);
        try {
          const res = await origFetch(input, Object.assign({}, init || {}, { signal: ctrl.signal }));
          clearTimeout(tid);
          if (res.ok) {
            const j = await res.clone().json().catch(function(){ return null; });
            if (j && j.found && j.m3u8_proxy) cSet(ck, j);
          }
          return res;
        } catch (_) {
          clearTimeout(tid);
          return mkJson({ found: false, ok: false });
        }
      }

      // Fast /api/fn_check: check Worker first (2.5s), then phone-side hdplay4u check!
      if (u.pathname === "/api/fn_check") {
        const title = u.searchParams.get("title") || u.searchParams.get("q") || "";
        const raw = u.searchParams.get("raw") || "";
        const ck = "holo_fn_v9_" + title.toLowerCase().slice(0, 60);
        const cached = cGet(ck, 900000);
        if (cached) return mkJson(cached);

        const ctrl = new AbortController();
        const tid = setTimeout(function() { ctrl.abort(); }, 2500);
        try {
          const res = await origFetch(input, Object.assign({}, init || {}, { signal: ctrl.signal }));
          clearTimeout(tid);
          if (res.ok) {
            const j = await res.clone().json().catch(function(){ return null; });
            if (j && j.found) {
              cSet(ck, j);
              return res;
            }
          }
        } catch (_) {
          clearTimeout(tid);
        }
        const nativeWatch = await withCap(resolveOnlineWatchNative(title, raw, "", "", ""), 6500, null);
        if (nativeWatch && nativeWatch.found) {
          const okObj = { found: true, ok: true, available: true, links: { hdplay: nativeWatch.m3u8_proxy } };
          cSet(ck, okObj);
          return mkJson(okObj);
        }
        return mkJson({ found: false, links: {} });
      }
    } catch (_) {}
    return origFetch(input, init);
  };
})();
