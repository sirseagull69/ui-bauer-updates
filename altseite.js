// Liest die bisherige Website eines Betriebs: Text, Bilder und ein Video. Nur öffentliche Seiten der genannten Adresse, nichts wird angeklickt oder abgeschickt.
// Die fremden Seiten laufen in unsichtbaren Fenstern ohne Speicher und ohne Zugriff auf die App. Ins Netz kommen sie nur durch das Tor hier unten,
// und das verbindet nur mit öffentlichen Adressen: nie mit diesem Rechner und nie mit dem Heimnetz. Wer uns nicht hereinlässt, wird nicht überlistet.
const net = require('net'), http = require('http'), dns = require('dns').promises;
const PRIVAT = new net.BlockList(), PRIVAT6 = new net.BlockList(); // dieselben Bereiche wie in heim/builder/tuer.js
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]].forEach(([a, n]) => PRIVAT.addSubnet(a, n));
[['::', 127], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]].forEach(([a, n]) => PRIVAT6.addSubnet(a, n, 'ipv6'));
const privat = ip => !net.isIP(ip) || (net.isIPv6(ip) ? PRIVAT6.check(ip, 'ipv6') : PRIVAT.check(ip));

// Das Tor: ein kleiner Zwischenhändler auf diesem Rechner. Es löst den Namen selbst auf und verbindet genau mit der geprüften Adresse
async function createTor({ aufloesen = h => dns.lookup(h, { all: true }).then(l => l.map(x => x.address)), verbinden = (port, ip) => net.connect(port, ip) } = {}) {
  const offen = new Set(), merk = s => { offen.add(s); s.on('close', () => offen.delete(s)); s.on('error', () => s.destroy()); return s; };
  async function ziel(host, port) { host = String(host).replace(/^\[|\]$/g, ''); if (port !== 443 && port !== 80) return null; const l = net.isIP(host) ? [host] : await aufloesen(host).catch(() => []); return l.length && !l.some(privat) ? l.find(net.isIPv4) || l[0] : null; }
  const s = http.createServer(async (q, a) => { // unverschlüsselte Seiten
    let u; try { u = new URL(q.url); } catch (e) {} const port = u && Number(u.port || 80), ip = u && u.protocol === 'http:' && await ziel(u.hostname, port); if (!ip) { a.writeHead(403); return a.end(); }
    const h = Object.assign({}, q.headers, { host: u.host }); delete h['proxy-connection']; const w = http.request({ /* kein „agent“: sonst gilt createConnection nicht */ createConnection: () => merk(verbinden(port, ip)), method: q.method, path: u.pathname + u.search, headers: h }, r => { a.writeHead(r.statusCode, r.headers); r.pipe(a); });
    w.on('error', () => (a.headersSent ? a.destroy() : (a.writeHead(502), a.end()))); q.pipe(w);
  });
  s.on('connection', merk); s.on('clientError', (e, c) => c.destroy());
  s.on('connect', async (q, c) => { const m = /^(\[[0-9a-f:]+\]|[^:]+):(\d+)$/i.exec(q.url), ip = m && await ziel(m[1], Number(m[2])); if (!ip) return c.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    const w = merk(verbinden(Number(m[2]), ip)); w.once('connect', () => { c.write('HTTP/1.1 200 OK\r\n\r\n'); w.pipe(c); c.pipe(w); }); c.on('close', () => w.destroy()); w.on('close', () => c.destroy()); });
  await new Promise((ja, nein) => { s.once('error', nein); s.listen(0, '127.0.0.1', ja); });
  return { port: s.address().port, ziel, zu: () => { s.close(); offen.forEach(x => x.destroy()); } };
}

// Bildagenturen: Die Lizenz gehört dem Betrieb vielleicht gar nicht mehr, oder sie gilt nicht für eine neue Seite. Solche Bilder kommen nie mit
const AGENTUR = /shutterstock|istock|getty.?images|adobe.?stock|fotolia|deposit.?photos|dreamstime|123rf|alamy|bigstock|stocksy|envato|unsplash|pexels|pixabay|photocase|westend61|stock.?(?:photo|foto)|-\d{5,9}_(?:\d{3,4})\.(?:jpe?g|png|webp)/i; // das letzte ist die Namensart von Pixabay
const KEINE = /datenschutz|privacy|cookie|\bagb\b|terms|widerruf|log-?in|anmeld|register|warenkorb|cart|checkout|konto|account|suche\b|search|feed|wp-admin|\.(?:pdf|zip|jpe?g|png|webp|gif|docx?|xlsx?|mp4)(?=\s|$)/i;
const rang = t => /impressum|imprint|legal/i.test(t) ? 100 : /kontakt|contact|anfahrt/i.test(t) ? 90 : /leistung|produkt|angebot|service|speise|karte|sortiment|kurse/i.test(t) ? 80 : /über|ueber|about|unternehmen|firma|team|geschichte|historie/i.test(t) ? 70 : /galerie|referenz|projekt|preis|zeiten/i.test(t) ? 60 : 30;
const IMPRESSUM = /impressum|imprint/i, SPERRE = /captcha|verify (?:that )?you are (?:a )?human|just a moment|attention required|access denied|zugriff verweigert|unusual traffic|sind sie ein mensch/i;
const ohneWww = h => String(h).toLowerCase().replace(/^www\./, ''), schluessel = u => { try { const x = new URL(u); return ohneWww(x.hostname) + decodeURI(x.pathname).replace(/\/(?:index\.\w+)?$/, '') + x.search; } catch (e) { return u; } };
// Dasselbe Bild in mehreren Größen zählt einmal
const gleich = u => { let p = u; try { p = decodeURIComponent(new URL(u).pathname); } catch (e) {} return p.split('/').pop().toLowerCase().replace(/[-_](?:\d{2,4}w|\d{2,4}x\d{2,4}|scaled|\d{3,4})(?=\.\w+$)/, '').replace(/\.\w+$/, '') || u; };
const grund = (t, art) => Object.assign(new Error(t), { altseite: true, art });
// Grob geschätzt, denn viele Seiten geben ihre Sprache falsch an
const englisch = t => { const z = re => (String(t).match(re) || []).length; return z(/\b(?:the|and|of|for|with|our|are|you)\b/gi) > 2 * z(/\b(?:der|die|das|und|für|mit|wir|ist|sie|von)\b/gi) + 4; };
const warte = ms => new Promise(r => setTimeout(r, ms)), frist = (p, ms) => Promise.race([p, new Promise((_, n) => setTimeout(() => n(new Error('frist')), ms))]);

// Läuft in der fremden Seite, in einer eigenen Welt: Die Seite kann nicht hineinpfuschen. Rollt einmal durch, denn vieles lädt erst dann
const ERNTE = async () => {
  const schlaf = ms => new Promise(r => setTimeout(r, ms)); for (let y = 0, n = 0; y < document.documentElement.scrollHeight && n < 14; y += innerHeight * .9, n++) { scrollTo(0, y); await schlaf(130); } scrollTo(0, 0); await schlaf(250);
  const url = u => { try { const x = new URL(u, document.baseURI); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } }, bilder = new Map(), videos = new Set();
  const bild = (u, x) => { u = url(u); if (!u || bilder.size > 120) return; const a = bilder.get(u); if (!a || a.flaeche < x.flaeche) bilder.set(u, Object.assign({ url: u }, x)); };
  const groesste = s => String(s || '').split(/,\s+/).map(t => { const m = t.trim().split(/\s+/); return [m[0], parseFloat(m[1]) || 1]; }).sort((a, b) => b[1] - a[1])[0];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect(), kopf = !!e.closest('header,nav,[class*=header i],[id*=header i],[class*=logo i],[id*=logo i]') || r.top < 160, x = { alt: (e.alt || e.title || e.getAttribute('aria-label') || '').slice(0, 120), flaeche: Math.round(r.width * r.height), kopf, heim: kopf && !!(a => a && /^\/(?:index\.\w+)?$/.test(a.pathname) && a.host === location.host)(e.closest('a[href]')), w: e.naturalWidth || 0, h: e.naturalHeight || 0 };
    if (e.tagName === 'IMG') { const g = [e, ...(e.closest('picture') ? e.closest('picture').querySelectorAll('source') : [])].map(q => groesste(q.srcset || q.dataset.srcset)).filter(q => q && q[0]).sort((a, b) => b[1] - a[1])[0]; bild(g ? g[0] : e.dataset.src || e.currentSrc || e.src, x); }
    else if (r.width > 200 && r.height > 120) { const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(e).backgroundImage); if (m) bild(m[1], x); }
  }
  for (const m of document.documentElement.outerHTML.matchAll(/["'(]((?:https?:)?\/\/?[^"'()\s<>]+?\.(?:mp4|webm)(?:\?[^"'()\s<>]*)?)["')]/gi)) { const u = url(m[1].replace(/&amp;/g, '&')); if (u) videos.add(u); }
  document.querySelectorAll('video,video source').forEach(v => { const u = url(v.currentSrc || v.src); if (u) videos.add(u); });
  const links = [...document.querySelectorAll('a[href]')].map(a => ({ url: url(a.getAttribute('href')), text: (a.innerText || a.title || '').trim().slice(0, 80) })).filter(a => a.url).slice(0, 400);
  document.querySelectorAll('[id*=cookie i],[class*=cookie i],[id*=consent i],[class*=consent i],[id*=iubenda i],[class*=iubenda i],[id*=usercentrics i],[role=dialog],script,style,noscript').forEach(e => e.remove());
  const d = document.querySelector('meta[name=description]');
  return { titel: document.title.slice(0, 160), lang: (document.documentElement.lang || '').slice(0, 2).toLowerCase(), beschreibung: (d && d.content || '').slice(0, 400), text: document.body.innerText.slice(0, 60000), links, bilder: [...bilder.values()], videos: [...videos].slice(0, 6) };
};
// Läuft in einem leeren Fenster ohne Netz: macht aus jeder Bildart dieselben zwei Größen wie die Oberfläche bei eigenen Fotos (bildLaden), bei Videos ein Standbild
const WANDELN = async (b64, typ) => {
  const roh = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), u = URL.createObjectURL(new Blob([roh], { type: typ })), mal = (q, w, h, max, g) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(q, 0, 0, c.width, c.height); return c.toDataURL('image/webp', g); };
  try {
    if (!/^video\//.test(typ)) { const i = new Image(); i.src = u; await i.decode(); const w = i.naturalWidth || 800, h = i.naturalHeight || 600; return { w, h, voll: mal(i, w, h, 1600, .84), klein: mal(i, w, h, 800, .7) }; }
    const v = document.createElement('video'), auf = e => new Promise((j, n) => { v.addEventListener(e, j, { once: true }); v.addEventListener('error', () => n(new Error('video')), { once: true }); setTimeout(() => n(new Error('video')), 12000); }); v.muted = true; v.preload = 'auto'; const da = auf('loadeddata'); v.src = u; await da;
    const hin = auf('seeked'); v.currentTime = Math.min(4, (isFinite(v.duration) ? v.duration : 3) / 3); await hin; return { w: v.videoWidth, h: v.videoHeight, sek: Math.round(v.duration || 0), klein: mal(v, v.videoWidth, v.videoHeight, 800, .7) };
  } finally { URL.revokeObjectURL(u); }
};

// Die Seiten als ein Text. Menü und Fußzeile stehen überall, deshalb zählt jede Zeile nur beim ersten Mal. Das Impressum hat immer Platz
function alsText(seiten, max = 16000) {
  const da = new Set(), teile = seiten.map(s => { const z = s.text.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x && !da.has(x) && (da.add(x), true)); return { imp: IMPRESSUM.test(s.url + ' ' + s.titel), kopf: '## ' + (s.titel || s.url), text: z.join('\n') }; }).filter(t => t.text);
  let frei = max - teile.filter(t => t.imp).reduce((n, t) => n + Math.min(2500, t.text.length), 0); return teile.map(t => { const n = t.imp ? 2500 : Math.min(5000, Math.max(0, frei)); if (!t.imp) frei -= Math.min(n, t.text.length); const x = t.text.slice(0, n); return x && t.kopf + '\n' + x; }).filter(Boolean).join('\n\n');
}

const VIDEO_MB = 12, BILD_MB = 8, SEITEN = 12;
let laufend = 0;
// adresse: wie der Nutzer sie geschrieben hat. Liefert {adresse, seiten, text, bilder, video, agentur, videoGrund} oder wirft einen Fehler, den man vorlesen kann
async function altseite(adresse, { signal, melden = () => {}, tor: torOpt, dauer = 90000 } = {}) {
  const { BrowserWindow, session } = require('electron'), name = 'altseite-' + Date.now() + '-' + ++laufend, ses = session.fromPartition(name), leer = session.fromPartition(name + '-leer'), fenster = new Set(), ende = Date.now() + dauer, rest = () => ende - Date.now();
  const halt = () => { if (signal && signal.aborted) throw Object.assign(new Error('Abgebrochen.'), { aborted: true }); };
  let start; try { start = new URL(/^https?:\/\//i.test(adresse) ? adresse : 'https://' + adresse); } catch (e) { throw grund('die Adresse stimmt nicht', 'adresse'); } if (start.username || start.password || start.port && !/^(80|443)$/.test(start.port)) throw grund('die Adresse stimmt nicht', 'adresse');
  const tor = await createTor(torOpt); const zu = () => { fenster.forEach(w => { if (!w.isDestroyed()) w.destroy(); }); tor.zu(); }; if (signal) signal.addEventListener('abort', zu, { once: true });
  const neuesFenster = s => { const w = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, disableDialogs: true, webgl: false, autoplayPolicy: 'user-gesture-required' } }), c = w.webContents; fenster.add(w); c.setAudioMuted(true); c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-prevent-unload', e => e.preventDefault()); return w; };
  try {
    await ses.setProxy({ proxyRules: `http=127.0.0.1:${tor.port};https=127.0.0.1:${tor.port}`, proxyBypassRules: '<-loopback>' }); // auch localhost geht durch das Tor und bleibt dort hängen
    for (const s of [ses, leer]) { s.setPermissionRequestHandler((c, p, f) => f(false)); s.setPermissionCheckHandler(() => false); s.on('will-download', e => e.preventDefault()); }
    ses.webRequest.onBeforeRequest((d, f) => f({ cancel: !/^(https?|data|blob|about):/i.test(d.url) })); leer.webRequest.onBeforeRequest((d, f) => f({ cancel: !/^(data|blob):/i.test(d.url) }));
    let host = '';
    async function lesen(w, url, erste) {
      const c = w.webContents; let status = 0; const merke = (e, u, code) => { status = code; }, weg = (e, u) => { if (!erste || fertig) e.preventDefault(); }; let fertig = false, fehler = null; c.on('did-navigate', merke); c.on('will-navigate', weg);
      const um = (e, u, da, haupt) => { if (haupt && !erste && ohneWww(new URL(u).hostname) !== host) e.preventDefault(); }; c.on('will-redirect', um);
      try { const bereit = new Promise(r => c.once('dom-ready', r)); await Promise.race([c.loadURL(url).catch(e => { fehler = e; }), bereit.then(() => warte(7000)), warte(Math.min(20000, rest()))]); halt(); if (fehler && !status) throw fehler; fertig = true; if (status >= 400) throw Object.assign(new Error('status'), { status }); await warte(500);
        const e = await frist(c.executeJavaScriptInIsolatedWorld(999, [{ code: '(' + ERNTE + ')()' }]), 12000); return Object.assign(e, { url: c.getURL() });
      } finally { if (!w.isDestroyed()) { c.off('did-navigate', merke); c.off('will-navigate', weg); c.off('will-redirect', um); c.stop(); } }
    }
    const w0 = neuesFenster(ses); let s0 = null, warum = null; melden({ adresse: start.hostname, n: 0 });
    for (const u of start.protocol === 'https:' && !/^https:/i.test(adresse) ? [start.href, start.href.replace(/^https:/, 'http:')] : [start.href]) { try { s0 = await lesen(w0, u, true); break; } catch (e) { halt(); warum = e; if (e.status) break; } }
    if (!s0) throw warum && /^(401|403|429|503)$/.test(warum.status) ? grund('die Seite lässt keine Programme herein', 'sperre') : warum && warum.status === 404 ? grund('dort gibt es keine Seite', 'weg') : warum && warum.status ? grund('der Server der Seite meldet einen Fehler', 'fehler') : grund('unter dieser Adresse antwortet nichts', 'netz');
    if (s0.text.length < 1500 && SPERRE.test(s0.titel + ' ' + s0.text)) throw grund('die Seite lässt keine Programme herein', 'sperre');
    host = ohneWww(new URL(s0.url).hostname); const seiten = [s0], gesehen = new Set([schluessel(s0.url)]), liste = [];
    const sammeln = s => { for (const l of s.links) { let u; try { u = new URL(l.url); } catch (e) { continue; } u.hash = ''; const k = schluessel(u.href); if (ohneWww(u.hostname) !== host || gesehen.has(k) || KEINE.test(u.pathname + ' ' + l.text) || s0.lang !== 'en' && /^\/(?:en|fr|es|it|nl|pl)(?:\/|$)/i.test(u.pathname)) continue; gesehen.add(k); liste.push({ url: u.href, r: rang(l.text + ' ' + u.pathname), nr: liste.length }); } liste.sort((a, b) => b.r - a.r || a.nr - b.nr); };
    sammeln(s0); melden({ adresse: host, n: 1 }); let begonnen = 1;
    const arbeiter = async w => { while (liste.length && begonnen < SEITEN && rest() > 40000) { const l = liste.shift(); begonnen++; try { const s = await lesen(w, l.url); if (ohneWww(new URL(s.url).hostname) === host && (englisch(s0.text) || !englisch(s.text))) { seiten.push(Object.assign(s, { r: l.r, nr: l.nr })); sammeln(s); melden({ adresse: host, n: seiten.length }); } } catch (e) { halt(); } } };
    await Promise.all([arbeiter(w0), arbeiter(neuesFenster(ses)), arbeiter(neuesFenster(ses))]); halt(); seiten.sort((a, b) => (b === s0) - (a === s0) || b.r - a.r || a.nr - b.nr);
    const text = (s0.beschreibung ? s0.beschreibung + '\n\n' : '') + alsText(seiten);

    // Bilder: erst das Logo, dann reihum von jeder Seite das größte, damit nicht zwölf vom selben Ort kommen
    const da = new Set(); let agentur = 0; const je = seiten.map(s => s.bilder.filter(b => { const k = gleich(b.url), name = b.url + ' ' + b.alt; if (da.has(k)) return false; da.add(k); if (AGENTUR.test(name)) { agentur++; return false; } b.logo = b.heim && b.flaeche > 0 && b.flaeche < 90000 || b.kopf && /logo|brand/i.test(name + (b.alt && s.titel.toLowerCase().includes(b.alt.toLowerCase()) ? ' logo' : '')); return !/flag|icon|sprite|pixel|badge|favicon|spacer/i.test(gleich(b.url)) && (b.logo || b.flaeche > 20000 || b.w * b.h > 90000); }).sort((a, b) => b.flaeche - a.flaeche));
    const logos = [].concat(...je).filter(b => b.logo).slice(0, 2), reihe = []; for (let i = 0; i < 6 && reihe.length < 20; i++) for (const l of je) { const b = l.filter(x => !logos.includes(x))[i]; if (b) reihe.push(b); }
    const holen = async (u, mb) => { const r = await frist(ses.fetch(u, { signal, credentials: 'omit' }), 15000); if (!r.ok) throw new Error(String(r.status)); if (Number(r.headers.get('content-length')) > mb * 1048576) throw Object.assign(new Error('gross'), { mb: Math.ceil(Number(r.headers.get('content-length')) / 1048576) }); const b = Buffer.from(await frist(r.arrayBuffer(), 25000)); if (b.length > mb * 1048576) throw Object.assign(new Error('gross'), { mb: Math.ceil(b.length / 1048576) }); return [b, String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()]; };
    const atelier = neuesFenster(leer); await atelier.loadURL('data:text/html,<meta charset=utf-8>'); const wandeln = (b, t) => frist(atelier.webContents.executeJavaScript(`(${WANDELN})(${JSON.stringify(b.toString('base64'))},${JSON.stringify(t)})`), 30000);
    const bilder = []; melden({ adresse: host, n: seiten.length, bilder: true });
    for (let i = 0, l = logos.concat(reihe).slice(0, 20); i < l.length && bilder.length < 16 && rest() > 12000; i += 5) bilder.push(...(await Promise.all(l.slice(i, i + 5).map(async b => { try { const [roh, typ] = await holen(b.url, BILD_MB); if (!/^image\//.test(typ)) return null; if (AGENTUR.test(roh.subarray(0, 65536).toString('latin1'))) { agentur++; return null; } const x = await wandeln(roh, typ); return x.w < (b.logo ? 60 : 300) || !b.logo && x.h < 160 ? null : Object.assign(x, { alt: b.alt, datei: gleich(b.url).slice(0, 60), logo: !!b.logo }); } catch (e) { halt(); return null; } }))).filter(Boolean));
    let video = null, videoGrund = ''; const filme = [...new Set([].concat(...seiten.map(s => s.videos)))].filter(u => !AGENTUR.test(u));
    for (const u of filme.slice(0, 3)) { if (rest() < 8000) { videoGrund = 'es hat zu lange gedauert'; break; } try { const [roh, typ] = await holen(u, VIDEO_MB), t = /webm/.test(typ + u) ? 'video/webm' : 'video/mp4', x = await wandeln(roh, t); if (!x.w) throw 0; video = Object.assign(x, { video: true, voll: 'data:' + t + ';base64,' + roh.toString('base64'), datei: gleich(u).slice(0, 60), alt: '' }); videoGrund = ''; break; } catch (e) { halt(); videoGrund = e && e.mb ? 'es hat ' + e.mb + ' MB, bis ' + VIDEO_MB + ' MB geht es' : 'es ließ sich nicht laden'; } }
    if (text.replace(/\s/g, '').length < 150 && !bilder.length) throw grund('dort steht fast kein Text', 'leer');
    return { adresse: host, seiten: seiten.length, text, bilder, video, videoGrund, agentur };
  } finally { if (signal) signal.removeEventListener('abort', zu); zu(); for (const s of [ses, leer]) s.clearStorageData().catch(() => {}); }
}

// Adressen im Auftrag. Mailadressen und Dinge wie „Node.js“ zählen nicht
const ADRESSE = /(?<![@\w.-])(?:https?:\/\/)?(?:[a-z0-9äöü](?:[a-z0-9äöü-]*[a-z0-9äöü])?\.)+(?:de|com|net|org|info|eu|at|ch|li|lu|io|co|biz|shop|store|online|site|website|app|dev|berlin|hamburg|koeln|bayern|nrw|gmbh|haus|cafe|restaurant|bio|club|team|studio|design|works|services|me|tv|fr|it|nl|pl|uk|es|dk|cz)(?![\w-]|\.\w)(?:\/[^\s<>"'„“”)]*)?/gi;
const adressen = t => [...new Set((String(t || '').match(ADRESSE) || []).map(x => x.replace(/[.,;:!?]+$/, '')))].slice(0, 4);
module.exports = { altseite, adressen, createTor, privat, alsText, AGENTUR };
