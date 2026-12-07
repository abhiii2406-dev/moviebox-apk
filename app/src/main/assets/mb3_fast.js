(function(){
  if (window.__MB3_FAST_V4__) return;
  window.__MB3_FAST_V4__ = true;

  if (!window.Telegram) window.Telegram = {};
  if (!window.Telegram.WebApp) {
    window.Telegram.WebApp = {
      initData: 'user=%7B%22id%22%3A999999999%2C%22first_name%22%3A%22Guest%22%7D',
      initDataUnsafe: { user: { id: 999999999, first_name: 'Guest', username: 'apk_user' } },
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

  function nativeGet(url, ref) {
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
      }, 12000);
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

    const body = doc.querySelector("main, .page-body, .entry-content, article") || doc.body;
    const screenshots = [];
    const seenImg = new Set();
    const posterFile = imgBaseName(poster);
    const badImgRe = /(whatsapp|wa\.me|join|telegram|t\.me|channel|banner|promo|ads|logo|icon|avatar|emoji|imdb|rating|button|gif|badge|how-to|download-now|subscribe|follow)/i;

    body.querySelectorAll("img").forEach(function(im) {
      const src = (im.getAttribute("data-src") || im.getAttribute("data-lazy-src") || im.getAttribute("src") || "").trim();
      if (!src || !src.startsWith("http") || seenImg.has(src)) return;
      const alt = (im.getAttribute("alt") || "") + " " + (im.getAttribute("class") || "");
      const parentA = im.closest ? im.closest("a") : null;
      const pHref = parentA ? (parentA.getAttribute("href") || "") : "";
      if (badImgRe.test(src) || badImgRe.test(alt) || badImgRe.test(pHref)) return;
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
    const hostRe = /(hubcloud|hubcdn|hubdrive|hblinks|gdflix|gdtot|filepress|pixeldrain|gadgetsweb|crypto|vcloud|fastdl|drive\.|gofile|stream|watch|download)/i;
    body.querySelectorAll("a[href]").forEach(function(a) {
      const href = (a.getAttribute("href") || "").trim();
      if (!href || !href.startsWith("http") || seenL.has(href)) return;
      if (/hdhub4u|t\.me|telegram|whatsapp|wa\.me|facebook|twitter|instagram|imdb\.com|youtube\.com|youtu\.be|mailto:|#/i.test(href)) return;
      let label = cleanT(a.textContent || "");
      const parentT = a.parentElement ? cleanT(a.parentElement.textContent || "") : "";
      if (label.length < 3 && parentT.length >= 3 && parentT.length <= 90) label = parentT;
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
    const ck = "mb3_m_v4_" + target.slice(-80);
    const cached = cGet(ck, 1800000);
    if (cached && cached.links && cached.links.length) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const nr = await nativeGet(target, BASE + "/");
        if (nr.ok && nr.text) {
          const parsed = parseMoviePage(nr.text, target);
          if (parsed.links.length > 0) {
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
      seen.add(url);
      mirrors.push({ label: label, name: label, url: url });
    };

    let cur = startUrl;
    for (let hop = 0; hop < 4; hop++) {
      if (/\.(mp4|mkv|m3u8)(\?|$)/i.test(cur) || /googleusercontent\.com|pixeldrain\.com\/api\/file|r2\.dev|workers\.dev\/dl/i.test(cur)) {
        addMirror("Direct Fast Stream", cur);
        break;
      }
      const nr = await nativeGet(cur, cur);
      if (!nr.ok || !nr.text) break;
      const html = nr.text;
      const fUrl = nr.finalUrl || cur;

      const mDirect = html.match(/https?:\/\/(?:video-downloads\.googleusercontent\.com|[^\s"'<>]+?\.(?:mp4|mkv|m3u8)|pixeldrain\.com\/api\/file\/[A-Za-z0-9_-]+)[^\s"'<>]*/gi) || [];
      mDirect.forEach(function(u, idx) {
        addMirror(idx === 0 ? "Fast Direct Play" : ("Direct Mirror " + (idx + 1)), u.replace(/&amp;/g, "&"));
      });

      const pd = html.match(/https?:\/\/pixeldrain\.com\/u\/([A-Za-z0-9_-]+)/i);
      if (pd) addMirror("Pixeldrain Fast", "https://pixeldrain.com/api/file/" + pd[1]);
      if (mirrors.length > 0) break;

      const nextM = html.match(/https?:\/\/(?:gamerxyt\.com|hubcloud\.[a-z]+|hubcdn\.[a-z]+|vcloud\.[a-z]+)[^\s"'<>]+/i)
        || html.match(/var\s+url\s*=\s*['"](https?:\/\/[^'"]+)['"]/i)
        || html.match(/location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
      if (nextM) {
        const nxt = (nextM[1] || nextM[0]).replace(/&amp;/g, "&");
        if (nxt && nxt !== cur && nxt !== fUrl) {
          cur = nxt;
          continue;
        }
      }
      break;
    }
    return mirrors;
  }

  async function fetchLivePage(pg) {
    const ck = "mb3_p_v4_" + pg;
    const cached = cGet(ck, 600000);
    if (cached && cached.length >= 10) return cached;
    if (inflight[ck]) return inflight[ck];
    inflight[ck] = (async function() {
      try {
        const u = pg <= 1 ? (BASE + "/") : (BASE + "/page/" + pg + "/");
        const nr = await nativeGet(u, BASE + "/");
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
    // 1. Pre-load next 2 pages in background
    if (pg < 12) {
      setTimeout(function() { fetchLivePage(pg + 1).catch(function(){}); }, 150);
      setTimeout(function() { fetchLivePage(pg + 2).catch(function(){}); }, 600);
    }
    // 2. Pre-load top 8 movies' detail pages & posters in parallel
    if (Array.isArray(items) && items.length) {
      items.slice(0, 8).forEach(function(it, idx) {
        if (it.img) { try { var im = new Image(); im.src = it.img; } catch (_) {} }
        if (it.url) {
          setTimeout(function() { fetchMovieNative(it.url).catch(function(){}); }, 250 + idx * 120);
        }
      });
    }
  }

  // Live Search-as-You-Type hook
  setTimeout(function() {
    try {
      const inp = document.querySelector('input[type="search"], input[type="text"], #searchInput, #q');
      const btn = Array.from(document.querySelectorAll("button")).find(function(b) { return /search/i.test(b.textContent || ""); });
      if (inp && btn && !inp.__mb3Live) {
        inp.__mb3Live = true;
        let t = null;
        inp.addEventListener("input", function() {
          clearTimeout(t);
          const v = (inp.value || "").trim();
          if (v.length >= 3) {
            t = setTimeout(function() { btn.click(); }, 450);
          }
        });
      }
    } catch (_) {}
  }, 1500);

  window.fetch = async function(input, init) {
    const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
    try {
      const u = new URL(rawUrl, location.origin);

      if (u.pathname === "/api/search") {
        const q = (u.searchParams.get("q") || "").trim();
        if (q.length < 2) return mkJson({ q: q, items: [] });
        const ck = "mb3_s_v4_" + q.toLowerCase();
        const cached = cGet(ck, 600000);
        if (cached && cached.length) return mkJson({ q: q, items: cached });
        const su = SRCH + "?q=" + encodeURIComponent(q) + "&query_by=post_title&sort_by=sort_by_date:desc&limit=24&highlight_fields=none&use_cache=true&page=1";
        const nr = await nativeGet(su, BASE + "/");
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
      }

      if (u.pathname === "/api/latest") {
        const pg = Math.max(1, parseInt(u.searchParams.get("page") || "1", 10) || 1);
        const ck = "mb3_p_v4_" + pg;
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
          if (parsed && parsed.links && parsed.links.length) return mkJson(parsed);
        }
      }

      if (u.pathname === "/api/resolve") {
        const ru = (u.searchParams.get("url") || "").trim();
        if (ru.startsWith("http")) {
          const ck = "mb3_r_v4_" + ru.slice(-80);
          const cached = cGet(ck, 900000);
          if (cached && cached.length) return mkJson({ mirrors: cached });
          const mirrors = await resolveNative(ru);
          if (mirrors.length > 0) {
            cSet(ck, mirrors);
            return mkJson({ mirrors: mirrors });
          }
        }
      }
    } catch (_) {}
    return origFetch(input, init);
  };
})();
