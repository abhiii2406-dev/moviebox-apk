(function(){
  if (window.__HOLO_TV_V5__) return;
  window.__HOLO_TV_V5__ = true;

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
  const inflight = {};
  let seq = 0;

  // Rename visible MOVIE BOX header to HOLO TV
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

  function nativeGet(url, ref, ms) {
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
      }, ms || 9000);
      pending[id] = function(res) {
        clearTimeout(timer);
        resolve(res);
      };
      window.AndroidBridge.fetchAsync(id, url, ref || "");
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
      const candidates = [step1, step2, rot13(step1), rot13(step2)];
      for (const c of candidates) {
        if (!c) continue;
        if (/^https?:\/\//i.test(c.trim())) return c.trim();
        let dec = safeAtob(c);
        const tryStrs = [c, dec, rot13(dec)];
        for (const s of tryStrs) {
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

  function parseMoviePage(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const h1 = doc.querySelector("h1.page-title, h1.entry-title, h1, title");
    const title = cleanT(h1 ? h1.textContent : "Movie");
    const og = doc.querySelector('meta[property="og:image"]');
    let poster = og ? (og.getAttribute("content") || "").trim() : "";

    // Strictly pick post body (NOT whole <main> which contains related movies)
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
      // Skip if image is wrapped in a link to another hdhub4u movie post
      if (pHref && /hdhub4u/i.test(pHref) && !/\.(jpg|jpeg|png|webp)(\?|$)/i.test(pHref)) return;
      const fname = imgBaseName(src);
      if (poster && (src === poster || (posterFile && fname === posterFile))) return;
      seenImg.add(src);
      if (!poster) {
        poster = src;
      } else if (screenshots.length < 6) {
        screenshots.push(src);
      }
    });

    const links = [];
    const seenL = new Set();
    const hostRe = /(hubcloud|hubcdn|hubdrive|hblinks|gdflix|gdtot|filepress|pixeldrain|gadgetsweb|taazabull|crypto|vcloud|fastdl|drive\.|gofile|stream|watch|download)/i;
    body.querySelectorAll("a[href]").forEach(function(a) {
      const href = (a.getAttribute("href") || "").trim().replace(/&amp;/g, "&");
      if (!href || !href.startsWith("http") || seenL.has(href)) return;
      if (/hdhub4u|t\.me|telegram|whatsapp|wa\.me|facebook|twitter|instagram|imdb\.com|youtube\.com|youtu\.be|mailto:|#/i.test(href)) return;
      let label = cleanT(a.textContent || "");
      const parentT = a.parentElement ? cleanT(a.parentElement.textContent || "") : "";
      if (label.length < 3 && parentT.length >= 3 && parentT.length <= 95) label = parentT;
      if (!hostRe.test(href) && !/(480p|720p|1080p|2160p|4k|episode|ep\s*\d|download|watch|pack|season|hubcloud|drive)/i.test(label + " " + parentT)) return;
      seenL.add(href);
      links.push({
        label: (label || "Download / Watch").slice(0, 72),
        title: (label || "Download / Watch").slice(0, 72),
        url: href
      });
    });

    return { title: title, poster: poster, source: pageUrl, screenshots: screenshots, links: links };
  }

  async function fetchMovieNative(mvUrl) {
    const target = mvUrl.replace(/^https?:\/\/[^/]*hdhub4u[^/]*/i, BASE);
    const ck = "holo_m_v5_" + target.slice(-80);
    const cached = cGet(ck, 1800000);
    if (cached && cached.links && cached.links.length) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const nr = await nativeGet(target, BASE + "/", 8500);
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

  async function resolveNative(startUrl) {
    const mirrors = [];
    const seen = new Set();
    const addMirror = function(label, url) {
      if (!url || !url.startsWith("http") || seen.has(url)) return;
      const cleanU = url.replace(/&amp;/g, "&").trim();
      if (seen.has(cleanU)) return;
      seen.add(cleanU);
      mirrors.push({ label: label, name: label, url: cleanU });
    };

    const t0 = Date.now();
    let cur = startUrl.replace(/&amp;/g, "&");
    let bestHop = cur;

    for (let hop = 0; hop < 6; hop++) {
      if (Date.now() - t0 > 7500) break;
      if (/\.(mp4|mkv|m3u8)(\?|$)/i.test(cur) || /googleusercontent\.com|pixeldrain\.(?:com|dev)\/api\/file|r2\.dev|fsl\.gigabytes|workers\.dev\/dl/i.test(cur)) {
        addMirror("Direct Fast Stream", cur);
        break;
      }

      let nr = await nativeGet(cur, bestHop, 5500);
      if (!nr.ok || !nr.text) break;
      let html = nr.text;
      let fUrl = nr.finalUrl || cur;
      bestHop = fUrl;

      // Cookie-reload gate (e.g. hubcdn.wiki)
      if (/location\.reload|document\.cookie/i.test(html) && html.length < 15000 && !/hubcloud\.php|pixeldrain|googleusercontent/i.test(html)) {
        const nr2 = await nativeGet(fUrl, fUrl, 5000);
        if (nr2.ok && nr2.text) { html = nr2.text; fUrl = nr2.finalUrl || fUrl; bestHop = fUrl; }
      }

      // 1. Direct media / fast download servers
      const directRe = /https?:\/\/(?:video-downloads\.googleusercontent\.com|[^\s"'<>]+?\.r2\.dev\/[^\s"'<>]+|fsl[^\s"'<>]+|pixeldrain\.(?:com|dev)\/api\/file\/[A-Za-z0-9_-]+|[^\s"'<>]+?\.(?:mp4|mkv|m3u8)(?:\?[^\s"'<>]*)?)[^\s"'<>]*/gi;
      const mDirect = html.match(directRe) || [];
      mDirect.forEach(function(u, idx) {
        if (/logo|sample|trailer|ads/i.test(u)) return;
        const lbl = /pixeldrain/i.test(u) ? "Pixeldrain Fast"
          : /fsl/i.test(u) ? "FSL Fast Server"
          : /googleusercontent/i.test(u) ? "Google Direct Fast"
          : /r2\.dev/i.test(u) ? "Cloudflare R2 Fast"
          : (idx === 0 ? "Direct Fast Play" : ("Direct Mirror " + (idx + 1)));
        addMirror(lbl, u);
      });

      const pd = html.match(/https?:\/\/pixeldrain\.(?:com|dev)\/u\/([A-Za-z0-9_-]+)/i);
      if (pd) addMirror("Pixeldrain Fast", "https://pixeldrain.com/api/file/" + pd[1]);

      if (mirrors.length > 0) break;

      // 2. GadgetsWeb / Taazabull JS token decoder
      const gNext = decodeGadgetsToken(html);
      if (gNext && gNext !== cur && gNext !== fUrl) {
        cur = gNext;
        bestHop = cur;
        continue;
      }

      // 3. HubCloud / GamerXYT / HBLinks / HubCDN next-hop extraction
      let nxt = "";
      const reList = [
        /https?:\/\/gamerxyt\.com\/hubcloud\.php[^\s"'<>]+/i,
        /https?:\/\/[^\s"'<>]*hubcloud\.[a-z]+\/[^\s"'<>]*(?:hubcloud\.php|drive|video)[^\s"'<>]*/i,
        /https?:\/\/(?:hubcloud|vcloud|hubcdn)\.[a-z]+\/[^\s"'<>]+/i,
        /https?:\/\/hblinks\.[a-z]+\/[^\s"'<>]+/i,
        /https?:\/\/(?:hubdrive|gdflix)\.[a-z]+\/[^\s"'<>]+/i,
        /var\s+(?:url|reurl|link)\s*=\s*['"](https?:\/\/[^'"]+)['"]/i,
        /location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i,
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
        bestHop = cur;
        continue;
      }
      break;
    }

    // Never return empty if we have a valid host link — avoids infinite spinner!
    if (mirrors.length === 0 && bestHop && bestHop.startsWith("http")) {
      addMirror("Open Fast Server", bestHop);
    }
    return mirrors;
  }

  async function fetchLivePage(pg) {
    const ck = "holo_p_v5_" + pg;
    const cached = cGet(ck, 600000);
    if (cached && cached.length >= 10) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const u = pg <= 1 ? (BASE + "/") : (BASE + "/page/" + pg + "/");
        const nr = await nativeGet(u, BASE + "/", 8500);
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

  function turboPreload(pg, items) {
    if (pg < 12) {
      setTimeout(function() { fetchLivePage(pg + 1).catch(function(){}); }, 150);
      setTimeout(function() { fetchLivePage(pg + 2).catch(function(){}); }, 600);
    }
    if (Array.isArray(items) && items.length) {
      items.slice(0, 8).forEach(function(it, idx) {
        if (it.img) { try { var im = new Image(); im.src = it.img; } catch (_) {} }
        if (it.url) {
          setTimeout(function() { fetchMovieNative(it.url).catch(function(){}); }, 250 + idx * 120);
        }
      });
    }
  }

  // Live Search-as-You-Type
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
        const ck = "holo_s_v5_" + q.toLowerCase();
        const cached = cGet(ck, 600000);
        if (cached && cached.length) return mkJson({ q: q, items: cached });
        const su = SRCH + "?q=" + encodeURIComponent(q) + "&query_by=post_title&sort_by=sort_by_date:desc&limit=24&highlight_fields=none&use_cache=true&page=1";
        const nr = await nativeGet(su, BASE + "/", 8000);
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
              items.slice(0, 4).forEach(function(it, idx) {
                setTimeout(function() { fetchMovieNative(it.url).catch(function(){}); }, 200 + idx * 150);
              });
            }
            return mkJson({ q: q, items: items });
          } catch (_) {}
        }
        return mkJson({ q: q, items: [] });
      }

      if (u.pathname === "/api/latest") {
        const pg = Math.max(1, parseInt(u.searchParams.get("page") || "1", 10) || 1);
        const ck = "holo_p_v5_" + pg;
        const cached = cGet(ck, 600000);
        if (cached && cached.length >= 10) {
          turboPreload(pg, cached);
          return mkJson({ page: pg, items: cached });
        }
        const live = await fetchLivePage(pg);
        if (live.length) {
          turboPreload(pg, live);
          return mkJson({ page: pg, items: live });
        }
      }

      if (u.pathname === "/api/movie") {
        const mv = (u.searchParams.get("url") || "").trim();
        if (mv.startsWith("http")) {
          const parsed = await fetchMovieNative(mv);
          if (parsed) return mkJson(parsed);
        }
        return mkJson({ title: "Movie", poster: "", source: mv, screenshots: [], links: [] });
      }

      if (u.pathname === "/api/resolve") {
        const ru = (u.searchParams.get("url") || "").trim();
        if (!ru.startsWith("http")) return mkJson({ mirrors: [] });
        const ck = "holo_r_v5_" + ru.slice(-80);
        const cached = cGet(ck, 900000);
        if (cached && cached.length) return mkJson({ mirrors: cached });
        const mirrors = await resolveNative(ru);
        if (mirrors.length) cSet(ck, mirrors);
        return mkJson({ mirrors: mirrors });
      }

      // Cap slow Worker-only endpoints to 3.5s max so Online HD Stream banner NEVER hangs
      if (u.pathname === "/api/hp_resolve" || u.pathname === "/api/fn_check") {
        const ctrl = new AbortController();
        const tid = setTimeout(function() { ctrl.abort(); }, 3500);
        try {
          const res = await origFetch(input, Object.assign({}, init || {}, { signal: ctrl.signal }));
          clearTimeout(tid);
          return res;
        } catch (_) {
          clearTimeout(tid);
          return mkJson({ ok: false, found: false, streams: [], error: "timeout" });
        }
      }
    } catch (_) {}
    return origFetch(input, init);
  };
})();
