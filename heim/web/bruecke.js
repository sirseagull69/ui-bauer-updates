// Ersetzt preload.js: dieselben Aufrufe von window.bauer, nur über das Netz. Läuft vor dem Hauptskript von index.html.
(() => {
  const G = window.__gnista, $ = id => document.getElementById(id), schlaf = ms => new Promise(f => setTimeout(f, ms)), kennung = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  const raus = () => location.reload(); // die Startseite zeigt dann die Anmeldung
  async function anfrage(methode, pfad, x) {
    const r = await fetch(pfad, x === undefined ? { method: methode } : { method: methode, headers: { 'Content-Type': 'application/json' }, body: typeof x === 'string' || x instanceof Blob ? x : JSON.stringify(x) }), d = await r.json().catch(() => ({}));
    if (r.status === 401 && d.anmelden) { raus(); await schlaf(1e6); } if (!r.ok) throw Object.assign(new Error(d.error || 'Das hat nicht geklappt.'), { status: r.status, rev: d.rev }); return d;
  }
  // Kurze Störungen im WLAN schaden nicht: Mit derselben Nummer gefragt, führt der Server nichts doppelt aus
  async function ruf(was, x) {
    const n = kennung(); let da = false;
    for (let fehl = 0; ;) { try { const a = await anfrage('POST', '/api/ruf', da ? { n, nur: true } : { n, was, x }); if (!a.warte) return a.r === undefined ? null : a.r; da = true; fehl = 0; } catch (e) { if (e.status || ++fehl > 40) throw e; await schlaf(Math.min(5000, 400 * fehl)); } }
  }
  const mitFehler = p => p.catch(e => ({ error: e.status ? e.message : 'Der Server ist nicht erreichbar.' }));

  // Vorschau: Seiten laufen unter eigenem Namen in einem Rahmen, der nichts laden und nichts wegschicken kann. index.html setzt weiter srcdoc, daraus wird hier dieser Rahmen
  const wartend = new WeakMap(), RAHMEN = G.vorschau + '/rahmen';
  // Auf Wunsch ein Abbild der Vorschau, so wie sie gerade aussieht: Zeichenflächen als Bild, Eingaben, Rollstand, Dialoge, Animationen angehalten. Daraus macht der Prüfer das Foto der Stelle
  const ABBILD = '<script>(' + (() => {
    const ctx = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (art, o) { return ctx.call(this, art, /^(webgl2?|experimental-webgl)$/.test(art) ? Object.assign({}, o, { preserveDrawingBuffer: true }) : o); };
    const abbild = () => {
      const W = document.documentElement, alt = [...W.querySelectorAll('*')], neu = W.cloneNode(true), kopie = [...neu.querySelectorAll('*')], weg = [], paar = new Map(alt.map((e, i) => [e, kopie[i]])); paar.set(W, neu);
      const ist = getComputedStyle; for (const a of document.getAnimations ? document.getAnimations() : []) { const f = a.effect, e = f && f.target, k = e && !f.pseudoElement && paar.get(e); if (!k || !k.style) continue; const s = ist(e); for (const q of f.getKeyframes()) for (const n of Object.keys(q)) if (!/^(offset|computedOffset|easing|composite)$/.test(n)) { const c = n === 'cssFloat' ? 'float' : n.startsWith('--') ? n : n.replace(/[A-Z]/g, m => '-' + m.toLowerCase()); k.style.setProperty(c, s.getPropertyValue(c), 'important'); } }
      alt.forEach((e, i) => { const k = kopie[i], t = e.tagName;
        if (e.scrollLeft || e.scrollTop) k.setAttribute('data-gnista-roll', e.scrollLeft + ',' + e.scrollTop);
        if (t === 'SCRIPT' || t === 'NOSCRIPT' || t === 'IFRAME' || t === 'BASE' || t === 'META' && e.httpEquiv) return weg.push(k);
        if (t === 'STYLE' && e.sheet) { try { k.textContent = [...e.sheet.cssRules].map(r => r.cssText).join('\n'); } catch (x) {} }
        if (t === 'CANVAS') { let u = ''; try { u = e.toDataURL(); } catch (x) {} const m = document.createElement('img'), s = ist(e); for (const a of e.attributes) if (!/^(width|height)$/.test(a.name)) m.setAttribute(a.name, a.value); m.src = u; m.style.setProperty('width', s.width, 'important'); m.style.setProperty('height', s.height, 'important'); m.style.setProperty('display', s.display, 'important'); k.replaceWith(m); if (paar.get(e).style) m.style.cssText += ';' + k.style.cssText; }
        else if (t === 'INPUT') { if (/^(checkbox|radio)$/.test(e.type)) k.toggleAttribute('checked', e.checked); else if (e.type !== 'file') k.setAttribute('value', e.type === 'password' ? '•'.repeat(e.value.length) : e.value); if (e.type === 'password') k.type = 'text'; } else if (t === 'TEXTAREA') k.textContent = e.value; else if (t === 'OPTION') k.toggleAttribute('selected', e.selected);
        else if (t === 'IMG' && /^blob:/.test(e.currentSrc)) { try { const c = document.createElement('canvas'); c.width = e.naturalWidth; c.height = e.naturalHeight; c.getContext('2d').drawImage(e, 0, 0); k.src = c.toDataURL(); k.removeAttribute('srcset'); } catch (x) {} }
        if (t === 'DIALOG' && e.matches(':modal')) k.setAttribute('data-gnista-modal', ''); if (e.matches(':popover-open')) k.setAttribute('data-gnista-offen', ''); });
      weg.forEach(k => k.remove()); const w = document.scrollingElement || W; if (w.scrollLeft || w.scrollTop) neu.setAttribute('data-gnista-roll', w.scrollLeft + ',' + w.scrollTop);
      const st = document.createElement('style'); st.textContent = (document.adoptedStyleSheets || []).map(s => [...s.cssRules].map(r => r.cssText).join('\n')).join('\n') + '\n*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important}'; (neu.querySelector('head') || neu).append(st);
      return '<!DOCTYPE html>' + neu.outerHTML; };
    addEventListener('message', e => { if (e.source !== parent || !e.data || !e.data.gnistaAbbild) return; e.stopImmediatePropagation(); const nr = e.data.gnistaAbbild; let zu = false; const los = () => { if (zu) return; zu = true; let html = ''; try { html = abbild(); } catch (x) {} parent.postMessage({ gnistaAbbildDa: nr, html, w: innerWidth, h: innerHeight }, '*'); }; requestAnimationFrame(los); setTimeout(los, 300); });
  }).toString() + ')()<\/script>';
  Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', { configurable: true, get() { return ''; }, set(h) { h = String(h); wartend.set(this, this.id === 'pv' ? (/<head(\s[^>]*)?>/i.test(h) ? h.replace(/<head(\s[^>]*)?>/i, m => m + ABBILD) : h) : h); this.referrerPolicy = 'no-referrer'; this.src = RAHMEN; } });
  // Das erste „load“ ist nur der leere Rahmen, das zweite die Seite: Nur das zweite sieht index.html
  document.addEventListener('load', e => { const f = e.target; if (!(f instanceof HTMLIFrameElement) || !wartend.has(f)) return; e.stopImmediatePropagation(); const h = wartend.get(f); wartend.delete(f); f.contentWindow.postMessage({ gnistaSeite: h }, '*'); }, true);
  async function stelle(r) {
    const f = $('pv'), w = f.contentWindow, nr = kennung(); if (!w) return null;
    const x = await new Promise(ja => { const h = e => { if (e.source !== w || !e.data || e.data.gnistaAbbildDa !== nr) return; removeEventListener('message', h); ja(e.data); }; addEventListener('message', h); setTimeout(() => { removeEventListener('message', h); ja(null); }, 4000); w.postMessage({ gnistaAbbild: nr }, '*'); });
    if (!x || typeof x.html !== 'string' || !x.html || x.html.length > 5e7) return null; return ruf('stelle', { html: x.html, w: Number(x.w), h: Number(x.h), px: r.px, py: r.py }).catch(() => null);
  }

  // Verlauf auf dem Server. Es gehen nur geänderte Entwürfe hin, jeder mit dem Stand, auf dem die Änderung beruht
  const text = x => JSON.stringify(x), staende = new Map(G.verlauf.map(e => [e.id, e.rev])), zuletzt = new Map(); let vorher = null, setText = text(G.einstellungen.set), schreibt = Promise.resolve(), offen = 0, merkSet = 0;
  const ohneRev = l => l.map(({ rev, ...e }) => e), sag = t => { if (window.meldung) window.meldung(t); };
  const reihe = f => { offen++; schreibt = schreibt.then(async () => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (e.status || i > 30) throw e; await schlaf(Math.min(5000, 500 * (i + 1))); } }).catch(e => { if (e.status === 409) sag('Dieser Entwurf wurde auf einem anderen Gerät geändert. Hier steht jetzt der neue Stand.'); else sag('Nicht gespeichert: ' + (e.status ? e.message : 'Der Server ist nicht erreichbar.')); }).finally(() => { offen--; if (!offen && spaeter) abgleichen(spaeter); }); return schreibt; };
  addEventListener('beforeunload', e => { if (offen) e.preventDefault(); });
  const lager = {
    start: () => ({ builds: ohneRev(G.verlauf), set: G.einstellungen.set || {}, wiped: G.einstellungen.wiped }),
    sichern(builds, set, wiped) {
      const da = new Set(builds.map(b => b.id)); if (vorher) for (const id of vorher) if (!da.has(id)) { const rev = staende.get(id); zuletzt.delete(id); staende.delete(id); if (rev !== undefined) reihe(() => anfrage('DELETE', '/api/verlauf/' + id)); } vorher = da;
      for (const b of builds) { if (b.fern) continue; const t = text(b); if (zuletzt.get(b.id) === t) continue; zuletzt.set(b.id, t);
        reihe(async () => { if (zuletzt.get(b.id) !== t) return; try { staende.set(b.id, (await anfrage('PUT', '/api/verlauf/' + b.id, '{"basis":' + text(staende.get(b.id)) + ',"eintrag":' + t + '}')).rev); } catch (e) { if (e.status === 409) { zuletzt.delete(b.id); staende.set(b.id, e.rev); setTimeout(() => window.verlaufNeu && window.verlaufNeu([], [b.id], []), 0); } throw e; } }); }
      const s = text({ set, wiped }); if (s !== setText) { setText = s; clearTimeout(merkSet); merkSet = setTimeout(() => reihe(() => anfrage('PUT', '/api/einstellungen', s)), 300); }
    },
    async holen(id) { const x = await anfrage('GET', '/api/verlauf/' + encodeURIComponent(id)); staende.set(id, x.rev); return x; },
    merken: b => zuletzt.set(b.id, text(b)),
    bild: b => anfrage('PUT', '/api/bild/' + b.id, b), bilder: async ids => (await Promise.all(ids.map(id => anfrage('GET', '/api/bild/' + encodeURIComponent(id)).catch(() => null)))).filter(Boolean),
    weiter: (id, fn) => folgen(id, fn)
  };
  // Vergleicht die Liste vom Server mit dem, was hier steht
  let spaeter = null; function abgleichen(l) {
    spaeter = null; if (offen || !window.verlaufNeu) { spaeter = l; return; } const ids = new Set(l.map(e => e.id)), neu = l.filter(e => !staende.has(e.id)), anders = l.filter(e => staende.has(e.id) && staende.get(e.id) !== e.rev).map(e => e.id), weg = [...staende.keys()].filter(id => !ids.has(id)); if (!neu.length && !anders.length && !weg.length) return;
    if (!window.verlaufNeu(ohneRev(neu).reverse(), anders, weg)) { spaeter = l; return; } l.forEach(e => staende.set(e.id, e.rev)); weg.forEach(id => { staende.delete(id); zuletzt.delete(id); if (vorher) vorher.delete(id); }); neu.forEach(e => vorher && vorher.add(e.id)); anders.forEach(id => zuletzt.delete(id)); if (/^#einstellungen/.test(location.hash) && window.renderSet) window.renderSet();
  }

  // Ereignisse vom Server. Reißt die Verbindung ab, weil das Handy schläft, geht es danach genau dort weiter
  const folge = new Map(); let ws = null, versuch = 0, wieder = 0, lebt = 0;
  function folgen(id, fn, bereit = true) { return new Promise(ja => { folge.set(id, { nr: 0, fn, ja, bereit }); if (bereit && ws && ws.readyState === 1) ws.send(text({ folge: id, ab: 0 })); }); }
  const zeichen = an => { let z = $('getrennt'); if (an && !z) { z = document.createElement('div'); z.id = 'getrennt'; z.setAttribute('role', 'status'); z.textContent = 'Keine Verbindung zum Server'; document.body.append(z); } else if (!an && z) z.remove(); };
  function verbinden() {
    clearTimeout(wieder); if (ws && ws.readyState < 2) return; const w = ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws'); let auf = false; const uhr = setTimeout(() => w.close(), 8000);
    w.onopen = () => { auf = true; clearTimeout(uhr); versuch = 0; zeichen(false); folge.forEach((f, id) => f.bereit && w.send(text({ folge: id, ab: f.nr }))); };
    w.onmessage = e => { lebt = Date.now(); const m = JSON.parse(e.data), f = m.id && folge.get(m.id);
      if (m.t === 'e' && f && m.nr > f.nr) { f.nr = m.nr; try { f.fn(m.m); } catch (x) { console.error(x); } }
      else if (m.t === 'fertig' && f) { folge.delete(m.id); const r = m.r, id = r.ziel || r.id; if (id && r.rev) staende.set(id, r.rev); fertig(r); f.ja(r); setTimeout(() => { if (spaeter) abgleichen(spaeter); }, 400); }
      else if (m.t === 'ende') { if (!m.aborted) { titel(m.error ? 'Hat nicht geklappt' : 'Fertig'); sag(m.error ? 'Der Bau hat nicht geklappt: ' + m.error : m.kind === 'edit' ? 'Eine Änderung ist fertig und liegt im Verlauf.' : '„' + (m.name || 'Dein Entwurf') + '“ ist fertig und liegt im Verlauf.'); } }
      else if (m.t === 'hallo') { if (m.version !== G.version) return location.reload(); abgleichen(m.verlauf); if (window.gnistaLauf && m.laufend.length) window.gnistaLauf(m.laufend[0]); }
      else if (m.t === 'verlauf') abgleichen(m.liste); else if (m.t === 'lauf' && !folge.has(m.lauf.id) && window.gnistaLauf) window.gnistaLauf(m.lauf); };
    w.onclose = async () => { clearTimeout(uhr); if (ws !== w) return; if (++versuch > 1) zeichen(true); if (!auf) fetch('/api/schriften', { method: 'HEAD', cache: 'no-store' }).then(r => { if (r.status === 401) raus(); }).catch(() => {}); wieder = setTimeout(verbinden, Math.min(8000, 500 * versuch)); };
  }
  addEventListener('visibilitychange', () => { if (document.hidden) return; document.title = NAME; if (ws && ws.readyState === 1 && Date.now() - lebt < 60000) return; if (ws) { const w = ws; ws = null; w.close(); } verbinden(); }); addEventListener('online', verbinden);
  const NAME = document.title, titel = t => { if (document.hidden) document.title = '● ' + t + ' | ' + NAME; }, fertig = r => { if (!r.aborted) titel(r.error ? 'Hat nicht geklappt' : 'Fertig'); };

  const auf = (g, n) => x => mitFehler(ruf(g + '.' + n, x));
  window.bauer = {
    lager,
    make: async (id, kind, opts, fn) => { await schreibt; const p = folgen(id, fn, false); try { await ruf('make', { id, kind, opts }); } catch (e) { folge.delete(id); return { error: e.status ? e.message : 'Der Server ist nicht erreichbar.' }; } folge.get(id).bereit = true; if (ws && ws.readyState === 1) ws.send(text({ folge: id, ab: 0 })); return p; },
    enough: id => { ruf('enough', { id }).catch(() => {}); }, abort: id => { ruf('abort', { id }).catch(() => {}); },
    run: (id, input, model) => mitFehler(ruf('run', { id, input: String(input), model: String(model || '') })), onText: () => () => {},
    save: async (name, html) => { const datei = (String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().slice(0, 60) || 'Oberfläche') + '.html', a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = datei; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return { file: datei }; },
    online: { status: () => ruf('online.status').catch(() => ({ verbunden: false })), verbinden: auf('online', 'verbinden'), trennen: auf('online', 'trennen'), hoch: auf('online', 'hoch'), weg: auf('online', 'weg') },
    turbo: { status: () => ruf('turbo.status').catch(() => ({ verbunden: false, grenzen: [], summe: 0 })), verbinden: auf('turbo', 'verbinden'), trennen: auf('turbo', 'trennen'), grenze: auf('turbo', 'grenze') },
    antworten: { fragen: x => ruf('antworten.fragen', x), stand: () => ruf('antworten.stand'), halt: () => { ruf('antworten.halt').catch(() => {}); } },
    stelle, schriften: () => anfrage('GET', '/api/schriften'), aussehen: (q, dunkel) => { try { localStorage.setItem('gnista-aussehen', dunkel ? 'dark' : 'light'); } catch (e) {} },
    info: async () => ({ version: G.version, updates: false, hinweis: 'Neue Versionen kommen auf dem Server mit ./heim.sh aktualisieren.' }), checkUpdate: () => {}, installUpdate: () => {}, onUpdate: () => {}
  };
  window.gnistaHeim = { ruf, mitFehler, anfrage, verbinden, G, sag };

  // Texte, die nur für die Windows-App stimmen, und der Bereich „Server“. Beides vor dem Hauptskript, damit es ihn wie die anderen Bereiche behandelt
  for (const [k, t] of [[$('swHist') && $('swHist').parentNode, 'Auf deinem Server, für PC und Handy gleich.'], ...[['rwWeg', 'Löscht den Schlüssel von deinem Server.'], ['rwTurWeg', 'Er verschwindet von deinem Server.']].map(([id, t]) => [$(id), t])]) { const s = k && k.querySelector('small'); if (s) s.textContent = t; }
  if ($('updBtn')) $('updBtn').hidden = true;
  const li = document.createElement('li'); li.innerHTML = '<button type="button" data-s="secSrv">Server<small></small></button>'; $('sNav').append(li);
  const sec = document.createElement('section'); sec.className = 'sec'; sec.id = 'secSrv'; sec.innerHTML = `<button class="kn hell zur" type="button">Alle Einstellungen</button><h2>Server</h2><div class="karte">
    <div class="rw"><span>Claude<small id="srvClaude">Wird geprüft …</small></span><button class="kn" id="srvTest" type="button">Ausprobieren</button></div>
    <div class="rw"><span>Prüfung im Browser<small id="srvPruef"></small></span></div>
    <div class="rw"><span>Sicherung<small id="srvSich"></small></span><button class="kn" id="srvSichern" type="button">Jetzt sichern</button></div>
    <div class="rw"><span>Aus der Windows-App übernehmen<small>Dort unter Einstellungen, Verlauf: „Alles exportieren“. Zweimal einlesen verdoppelt nichts.</small></span><button class="kn" id="srvLes" type="button">Datei wählen</button><input id="srvDatei" type="file" accept=".json,application/json" hidden></div><div class="rw" id="srvErg" hidden></div>
    <details class="wert" name="wert" id="oleNeu" hidden><summary><span>Schlüssel von Ole<small id="oleS"></small></span><b></b></summary><div class="wahl"><label class="feld"><input id="oleF" type="password" autocomplete="off" spellcheck="false" aria-label="Schlüssel von Ole"></label><button class="kn" id="oleOk" type="button">Speichern</button><button class="kn" id="oleWeg" type="button">Schlüssel löschen</button></div></details></div>
    <h2>Angemeldete Geräte</h2><div class="karte" id="srvGer"></div>`; document.querySelector('.secs').append(sec);
  const ole = document.createElement('button'); ole.className = 'kn'; ole.id = 'zuOle'; ole.type = 'button'; ole.hidden = true; ole.textContent = 'Zu Ole schicken'; $('stellen').after(ole);
})();
