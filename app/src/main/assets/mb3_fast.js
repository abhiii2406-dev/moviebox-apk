(function(){
  if (window.__HOLO_TV_V7__) return;
  window.__HOLO_TV_V7__ = true;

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
  const SRCH = "https://search.pingora.fyi/collections/post/documents/search";
  const origFetch = window.fetch.bind(window);
  const pending = {};
  const vPending = {};
  const inflight = {};
  let seq = 0;
  let activeMovieUrl = "";
  let activeMovieTitle = "HOLO TV";
  let lastVerifiedStreams = [];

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
  setTimeout(rebrandUI, 300);
  setTimeout(rebrandUI, 1500);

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
      }, ms || 6000);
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
      }, ms || 4800);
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

  // ---- HOLO TV Instant In-App Direct Stream Player ----
  function openHoloPlayer(streamUrl, label) {
    try {
      let ov = document.getElementById("holoDirectModal");
      if (ov) ov.remove();
      ov = document.createElement("div");
      ov.id = "holoDirectModal";
      ov.style.cssText = "position:fixed;inset:0;z-index:999999;background:#08090F;display:flex;flex-direction:column;";
      const safeTitle = (activeMovieTitle || "HOLO TV") + (label ? (" • " + label) : "");
      ov.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#121521;border-bottom:1px solid #222638;">' +
          '<div style="color:#fff;font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:78%;">' + safeTitle.replace(/</g, "&lt;") + '</div>' +
          '<button id="holoClosePl" style="background:#FF0000;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;font-size:13px;">Close</button>' +
        '</div>' +
        '<div style="flex:1;display:flex;align-items:center;justify-content:center;background:#000;position:relative;">' +
          '<video id="holoVid" controls autoplay playsinline style="width:100%;max-height:100%;background:#000;"></video>' +
        '</div>' +
        '<div style="padding:12px 14px;background:#121521;display:flex;flex-direction:column;gap:8px;border-top:1px solid #222638;">' +
          '<div style="color:#9aa3b2;font-size:11px;text-align:center;">MKV / Hindi Dual-Audio ke liye neeche MX/VLC Player best chalta hai:</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<button id="holoExtPlay" style="flex:1;background:#FF0000;color:#fff;border:none;border-radius:10px;padding:11px;font-weight:700;font-size:13px;">▶ Play in MX / VLC Player</button>' +
            '<button id="holoExtDl" style="flex:1;background:#16A34A;color:#fff;border:none;border-radius:10px;padding:11px;font-weight:700;font-size:13px;">⬇ Direct Download</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(ov);
      const vid = document.getElementById("holoVid");
      vid.src = streamUrl;
      vid.play().catch(function(){});
      document.getElementById("holoClosePl").onclick = function() {
        try { vid.pause(); vid.src = ""; } catch (_) {}
        ov.remove();
      };
      document.getElementById("holoExtPlay").onclick = function() {
        try { vid.pause(); } catch (_) {}
        if (window.AndroidBridge && window.AndroidBridge.playDirectVideo) {
          window.AndroidBridge.playDirectVideo(streamUrl, safeTitle);
        } else if (window.AndroidBridge) {
          window.AndroidBridge.openExternal(streamUrl);
        }
      };
      document.getElementById("holoExtDl").onclick = function() {
        if (window.AndroidBridge) window.AndroidBridge.openExternal(streamUrl);
      };
    } catch (_) {}
  }

  function upgradeWatchBanner(topLinks) {
    try {
      if (!Array.isArray(topLinks) || !topLinks.length) return;
      const playable = [];
      topLinks.forEach(function(lk) {
        if (lk && Array.isArray(lk.mirrors) && lk.mirrors.length && lk.mirrors[0].url) {
          playable.push({
            q: lk.quality || "HD",
            size: lk.size || "",
            url: lk.mirrors[0].url
          });
        }
      });
      if (!playable.length) return;
      lastVerifiedStreams = playable;

      // Find spinning "Online HD Stream check ho raha hai..." or "Online Watch Abhi Available Nahi Hai" box
      const nodes = Array.from(document.querySelectorAll("div, button, section"));
      let target = null;
      for (const el of nodes) {
        if (el.id === "holoStreamCard" || el.closest("#holoStreamCard")) continue;
        const txt = (el.textContent || "").trim();
        if (txt.length > 260) continue;
        if (/Online HD Stream check ho raha hai|Online Watch Abhi Available Nahi Hai/i.test(txt)) {
          // Prefer the outermost card container that holds this message
          if (!target || target.contains(el)) target = el;
        }
      }
      if (!target) return;
      // Walk up 1 level if target is just inner text span/div inside the card
      if (target.parentElement && (target.parentElement.textContent || "").trim().length <= 240 &&
          /DIRECT DOWNLOAD ONLY|Online HD Stream/i.test(target.parentElement.textContent || "")) {
        target = target.parentElement;
      }

      const card = document.createElement("div");
      card.id = "holoStreamCard";
      card.style.cssText = "margin:10px 0;padding:12px;border-radius:12px;background:linear-gradient(135deg,#1d1118,#141826);border:1px solid rgba(255,0,0,0.45);";
      const btnsHtml = playable.slice(0, 3).map(function(p, idx) {
        const lbl = "▶ Watch " + p.q + (p.size ? (" (" + p.size + ")") : "");
        return '<button data-idx="' + idx + '" style="flex:1;min-width:95px;background:#FF0000;color:#fff;border:none;border-radius:9px;padding:10px 8px;font-weight:700;font-size:12px;cursor:pointer;">' + lbl + '</button>';
      }).join("");
      card.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">' +
          '<span style="color:#fff;font-weight:700;font-size:13px;">🎬 HOLO TV Instant Online Watch</span>' +
          '<span style="background:#16A34A;color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:99px;">VERIFIED</span>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:7px;">' + btnsHtml + '</div>';

      card.querySelectorAll("button[data-idx]").forEach(function(b) {
        b.onclick = function() {
          const item = playable[parseInt(b.getAttribute("data-idx"), 10)];
          if (item) openHoloPlayer(item.url, item.q);
        };
      });

      target.replaceWith(card);
    } catch (_) {}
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

  function getPrevContext(a) {
    try {
      let cur = a.closest ? (a.closest("p, div, li, h1, h2, h3, h4, h5, h6") || a.parentElement) : a.parentElement;
      for (let i = 0; i < 3 && cur; i++) {
        let prev = cur.previousElementSibling;
        for (let j = 0; j < 3 && prev; j++) {
          const t = cleanT(prev.textContent || "");
          if (t && t.length <= 160 && /(480p|720p|1080p|2160p|4k|episode|ep\s*\d|season|pack|hevc|x264|gb|mb)/i.test(t)) {
            return t;
          }
          prev = prev.previousElementSibling;
        }
        cur = cur.parentElement;
      }
    } catch (_) {}
    return "";
  }

  function extractLinkMeta(aText, parentT, prevT) {
    const combo = [aText, parentT, prevT].filter(Boolean).join(" | ");
    let quality = "";
    const epM = combo.match(/\b(?:episode|ep)\s*[-:#]?\s*(\d{1,3})\b/i);
    if (/\b(?:2160p|4k)\b/i.test(combo)) quality = "4K";
    else if (/\b1080p\b/i.test(combo)) quality = "1080p";
    else if (/\b720p\b/i.test(combo)) quality = "720p";
    else if (/\b480p\b/i.test(combo)) quality = "480p";
    else if (epM) quality = "EP " + epM[1];
    else if (/\b(?:zip|pack|complete|season)\b/i.test(combo)) quality = "Pack";
    else quality = (aText || "Download").slice(0, 22);

    const szM = combo.match(/\b(\d+(?:\.\d+)?\s*(?:GB|MB))\b/i);
    const size = szM ? szM[1].replace(/\s+/g, " ").toUpperCase() : "";

    const tags = [];
    if (epM && !/^EP\s/i.test(quality)) tags.push("EP " + epM[1]);
    if (/\b10bit\b/i.test(combo)) tags.push("10Bit");
    if (/\bhevc|x265\b/i.test(combo)) tags.push("HEVC");
    else if (/\bx264\b/i.test(combo)) tags.push("x264");
    if (/\bzip|pack\b/i.test(combo)) tags.push("Pack");
    if (/\bhindi\b/i.test(combo) && /\benglish|dual\b/i.test(combo)) tags.push("Dual Audio");
    else if (/\bhindi\b/i.test(combo)) tags.push("Hindi");
    let extra = tags.join(" • ");
    if (!extra && aText && aText.toLowerCase() !== quality.toLowerCase() && !/^download$/i.test(aText)) {
      extra = aText.slice(0, 42);
    }
    const label = (quality + (extra ? " • " + extra : "")).slice(0, 72);
    return { quality: quality, label: label, extra: extra, size: size };
  }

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
    body.querySelectorAll("a[href]").forEach(function(a) {
      const href = (a.getAttribute("href") || "").trim().replace(/&amp;/g, "&");
      if (!href || !href.startsWith("http") || seenL.has(href)) return;
      if (/hdhub4u|t\.me|telegram|whatsapp|wa\.me|facebook|twitter|instagram|imdb\.com|youtube\.com|youtu\.be|mailto:|#/i.test(href)) return;
      const aText = cleanT(a.textContent || "");
      const parentT = a.parentElement ? cleanT(a.parentElement.textContent || "") : "";
      const prevT = getPrevContext(a);
      if (!hostRe.test(href) && !/(480p|720p|1080p|2160p|4k|episode|ep\s*\d|download|watch|pack|season|hubcloud|drive)/i.test(aText + " " + parentT + " " + prevT)) return;
      seenL.add(href);
      const meta = extractLinkMeta(aText, parentT.length <= 130 ? parentT : "", prevT);
      links.push({
        quality: meta.quality,
        label: meta.label,
        title: meta.label,
        extra: meta.extra,
        size: meta.size,
        url: href
      });
    });

    return { title: title, poster: poster, source: pageUrl, imdb: imdb, imdb_id: imdb, screenshots: screenshots, links: links };
  }

  async function fetchMovieNative(mvUrl, isBg) {
    const target = normPostUrl(mvUrl);
    const ck = "holo_m_v7_" + target.slice(-80);
    const cached = cGet(ck, 1800000);
    if (cached && ((cached.links && cached.links.length) || cached.poster)) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const nr = await nativeGet(target, BASE + "/", 6500, isBg);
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
    if (/hblinks/i.test(u)) return 2;
    if (/hubcdn|vcloud/i.test(u)) return 3;
    if (/gadgetsweb|taazabull/i.test(u)) return 4;
    if (/pixeldrain/i.test(u)) return 5;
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

    // Probe all candidates in parallel with native 64-byte Range binary check
    const probed = await Promise.all(uniq.map(async function(c) {
      const v = await verifyMedia(c.url, ref || c.url, 4200);
      return { cand: c, v: v };
    }));

    const out = [], seenFinal = new Set(), seenKind = new Set();
    for (const item of probed) {
      if (!item.v || !item.v.ok || !item.v.finalUrl) continue;
      const fu = item.v.finalUrl;
      if (seenFinal.has(fu)) continue;
      const sk = serverKind(fu, item.cand.tx);
      if (seenKind.has(sk.key)) continue; // Avoid 3x duplicate "10Gbps Direct"
      seenFinal.add(fu);
      seenKind.add(sk.key);
      const lbl = sk.label + (item.v.sizeStr ? (" • " + item.v.sizeStr) : "");
      out.push({ label: lbl, name: lbl, url: fu, size: item.v.sizeStr || "" });
      if (out.length >= 3) break;
    }
    return out;
  }

  async function resolveNativeVerified(startUrl) {
    const t0 = Date.now();
    let cur = String(startUrl || "").replace(/&amp;/g, "&").trim();
    const b64u = decodeB64ParamUrl(cur);
    if (b64u) cur = b64u;
    let bestRef = cur;

    for (let hop = 0; hop < 6; hop++) {
      if (Date.now() - t0 > 5500) break;

      // Already looks like a direct file host -> verify immediately!
      if (/\.(mp4|mkv)(\?|$)/i.test(cur) || /googleusercontent\.com|pixeldrain\.(?:com|dev)\/(?:api\/file|u\/)|r2\.dev|fsl\.gigabytes|workers\.dev\/dl/i.test(cur)) {
        return await verifyAndFilterCandidates([{ url: cur, tx: "Direct" }], bestRef);
      }

      let nr = await nativeGet(cur, bestRef, 3800, false);
      if (!nr.ok || !nr.text) break;
      let html = nr.text;
      let fUrl = nr.finalUrl || cur;
      bestRef = fUrl;

      // Cookie-reload gate
      if (/location\.reload|document\.cookie/i.test(html) && html.length < 15000 && !/hubcloud\.php|pixeldrain|googleusercontent/i.test(html)) {
        const nr2 = await nativeGet(fUrl, fUrl, 3600, false);
        if (nr2.ok && nr2.text) { html = nr2.text; fUrl = nr2.finalUrl || fUrl; bestRef = fUrl; }
      }

      const rawCands = [];

      // 1. GamerXYT / HubCloud final server page buttons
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

      // 2. Direct binary URLs in HTML
      const directRe = /https?:\/\/(?:video-downloads\.googleusercontent\.com|[^\s"'<>]+?\.r2\.dev\/[^\s"'<>]+|[^\s"'<>]*fsl[^\s"'<>]+|pixeldrain\.(?:com|dev)\/(?:api\/file|u)\/[A-Za-z0-9_-]+|[^\s"'<>]+?\.(?:mp4|mkv)(?:\?[^\s"'<>]*)?)[^\s"'<>]*/gi;
      (html.match(directRe) || []).forEach(function(u) {
        rawCands.push({ url: u, tx: "" });
      });

      if (rawCands.length > 0) {
        const verified = await verifyAndFilterCandidates(rawCands, bestRef);
        if (verified.length > 0) return verified;

        // If 10Gbps/hubcdn buttons were 1-hop HTML redirectors, unwrap 2 of them in parallel
        if (Date.now() - t0 < 4800) {
          const unwrapped = [];
          await Promise.all(rawCands.slice(0, 2).map(async function(c) {
            const r2 = await nativeGet(c.url, bestRef, 2800, false);
            if (!r2.ok || !r2.text) return;
            const m2 = r2.text.match(/https?:\/\/(?:video-downloads\.googleusercontent\.com|[^\s"'<>]+?\.r2\.dev\/[^\s"'<>]+|[^\s"'<>]*fsl[^\s"'<>]+|pixeldrain\.(?:com|dev)\/api\/file\/[A-Za-z0-9_-]+|[^\s"'<>]+?\.(?:mp4|mkv)(?:\?[^\s"'<>]*)?)[^\s"'<>]*/gi) || [];
            m2.forEach(function(u) { unwrapped.push({ url: u, tx: c.tx }); });
            const vm = r2.text.match(/(?:var\s+(?:url|reurl|link)|location\.href)\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
            if (vm) unwrapped.push({ url: vm[1], tx: c.tx });
          }));
          if (unwrapped.length) {
            const v2 = await verifyAndFilterCandidates(unwrapped, bestRef);
            if (v2.length > 0) return v2;
          }
        }
        return []; // Do NOT return unverified junk links!
      }

      // 3. GadgetsWeb / Taazabull JS token decoder
      const gNext = decodeGadgetsToken(html);
      if (gNext && gNext !== cur && gNext !== fUrl) {
        cur = gNext;
        bestRef = cur;
        continue;
      }

      // 4. Next hop (HubCloud / GamerXYT / HBLinks / HubCDN / Meta Refresh)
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

    return []; // Strict: ZERO fake "Open Fast Server" links!
  }

  function withCap(promise, ms, fallbackVal) {
    return Promise.race([
      promise,
      new Promise(function(resolve) { setTimeout(function() { resolve(fallbackVal); }, ms); })
    ]);
  }

  async function verifyTopNative(mvUrl) {
    const target = normPostUrl(mvUrl);
    const ck = "holo_vt_v7_" + target.slice(-80);
    const cached = cGet(ck, 1800000);
    if (cached && cached.top_links && cached.top_links.length) {
      setTimeout(function() { upgradeWatchBanner(cached.top_links); }, 250);
      return cached;
    }
    if (inflight[ck]) return inflight[ck];

    inflight[ck] = (async function() {
      try {
        const parsed = await fetchMovieNative(target, false);
        const all = (parsed && Array.isArray(parsed.links)) ? parsed.links : [];
        if (!all.length) return { top_links: [], backup_links: [], removed_dead: 0 };

        // Group links by quality bucket (480p, 720p, 1080p, 4K), keeping top 2 hosts per bucket as fallback
        const chosenIdx = new Set();
        const buckets = [];
        for (const qKey of ["480p", "720p", "1080p", "4K"]) {
          const matches = [];
          all.forEach(function(lk, idx) {
            if (!chosenIdx.has(idx) && String(lk.quality || "").toLowerCase() === qKey.toLowerCase()) {
              matches.push({ lk: lk, idx: idx, sc: hostPriority(lk.url) });
            }
          });
          matches.sort(function(a, b) { return a.sc - b.sc; });
          if (matches.length) {
            const pick = matches.slice(0, 2);
            pick.forEach(function(p) { chosenIdx.add(p.idx); });
            buckets.push(pick.map(function(p) { return p.lk; }));
          }
        }

        // Series / episodes fallback: fill up to 5 buckets
        if (buckets.length < 3) {
          for (let i = 0; i < all.length && buckets.length < 5; i++) {
            if (!chosenIdx.has(i)) {
              chosenIdx.add(i);
              buckets.push([all[i]]);
            }
          }
        }

        const backup_links = all.filter(function(_, idx) { return !chosenIdx.has(idx); });
        let removed_dead = 0;

        // Resolve & binary-verify all buckets IN PARALLEL with 6.2s hard cap per bucket!
        const resolvedList = await Promise.all(buckets.map(async function(cands) {
          for (const lk of cands) {
            const mirrors = await withCap(resolveNativeVerified(lk.url), 6200, []);
            if (mirrors && mirrors.length > 0) {
              const bestSz = lk.size || (mirrors[0] && mirrors[0].size) || "";
              return {
                quality: lk.quality || lk.label || "Download",
                label: lk.label || lk.quality || "Download",
                extra: lk.extra || "",
                size: bestSz,
                url: lk.url,
                mirrors: mirrors
              };
            }
            removed_dead++;
          }
          return null;
        }));

        const top_links = resolvedList.filter(Boolean);
        const resObj = { top_links: top_links, backup_links: backup_links, removed_dead: removed_dead };
        if (top_links.length) {
          cSet(ck, resObj);
          setTimeout(function() { upgradeWatchBanner(top_links); }, 250);
          setTimeout(function() { upgradeWatchBanner(top_links); }, 1400);
        }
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
    const ck = "holo_p_v7_" + pg;
    const cached = cGet(ck, 600000);
    if (cached && cached.length >= 10) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const u = pg <= 1 ? (BASE + "/") : (BASE + "/page/" + pg + "/");
        const nr = await nativeGet(u, BASE + "/", 7000, isBg);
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
        const ck = "holo_s_v7_" + q.toLowerCase();
        const cached = cGet(ck, 600000);
        if (cached && cached.length) return mkJson({ q: q, items: cached });
        const su = SRCH + "?q=" + encodeURIComponent(q) + "&query_by=post_title&sort_by=sort_by_date:desc&limit=24&highlight_fields=none&use_cache=true&page=1";
        const nr = await nativeGet(su, BASE + "/", 7000, false);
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
        const ck = "holo_p_v7_" + pg;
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
        activeMovieUrl = mv;
        lastVerifiedStreams = [];
        if (mv.startsWith("http")) {
          const parsed = await fetchMovieNative(mv, false);
          if (parsed) {
            activeMovieTitle = parsed.title || "HOLO TV";
            return mkJson(parsed);
          }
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
        const ck = "holo_r_v7_" + ru.slice(-80);
        const cached = cGet(ck, 1200000);
        if (cached && cached.length) return mkJson({ mirrors: cached });
        const mirrors = await withCap(resolveNativeVerified(ru), 6500, []);
        if (mirrors.length) cSet(ck, mirrors);
        return mkJson({ mirrors: mirrors });
      }

      // Fast /api/fn_check: 3.5s cap so Online Watch banner NEVER hangs, then direct player upgrades it!
      if (u.pathname === "/api/fn_check") {
        const ck = "holo_fn_v7_" + u.search.slice(0, 120);
        const cached = cGet(ck, 1800000);
        if (cached) return mkJson(cached);
        const ctrl = new AbortController();
        const tid = setTimeout(function() { ctrl.abort(); }, 3500);
        try {
          const res = await origFetch(input, Object.assign({}, init || {}, { signal: ctrl.signal }));
          clearTimeout(tid);
          if (res.ok) {
            const j = await res.clone().json().catch(function(){ return null; });
            if (j && (j.found || j.available || j.ok)) {
              cSet(ck, j);
              return res;
            }
          }
        } catch (_) {
          clearTimeout(tid);
        }
        setTimeout(function() { upgradeWatchBanner(lastVerifiedStreams.map(function(s){ return { quality: s.q, size: s.size, mirrors: [{ url: s.url }] }; })); }, 400);
        return mkJson({ ok: false, found: false, available: false });
      }

      // /api/hp_resolve: 10s cap + fallback to verified direct stream player
      if (u.pathname === "/api/hp_resolve") {
        const ck = "holo_hp_v7_" + u.search.slice(0, 120);
        const cached = cGet(ck, 1800000);
        if (cached) return mkJson(cached);
        const ctrl = new AbortController();
        const tid = setTimeout(function() { ctrl.abort(); }, 10000);
        try {
          const res = await origFetch(input, Object.assign({}, init || {}, { signal: ctrl.signal }));
          clearTimeout(tid);
          if (res.ok) {
            const j = await res.clone().json().catch(function(){ return null; });
            if (j && j.found && j.m3u8_proxy) {
              cSet(ck, j);
              return res;
            }
          }
        } catch (_) {
          clearTimeout(tid);
        }
        if (lastVerifiedStreams.length) {
          setTimeout(function() { openHoloPlayer(lastVerifiedStreams[0].url, lastVerifiedStreams[0].q); }, 100);
        }
        return mkJson({ ok: false, found: false });
      }
    } catch (_) {}
    return origFetch(input, init);
  };
})();
