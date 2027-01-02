// Öffnet eine gebaute Seite unsichtbar in einem echten Browserfenster, misst, klickt alles durch und macht Bildschirmfotos.
// Die Seite ist abgeschottet: kein Node, kein Netz, keine neuen Fenster.
const { BrowserWindow, session, protocol, nativeImage } = require('electron');
// Muss vor dem Start der App stehen. Nur mit „standard“ versteht der Browser #anker richtig: sonst wird aus #a und #b „#a#b“, und das Menü gilt als Link nach draußen.
protocol.registerSchemesAsPrivileged([{ scheme: 'pruefseite', privileges: { standard: true } }]);

// Läuft in der geprüften Seite: Layout, Kontrast, Lesbarkeit
function audit(phone) {
  const out = [], vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true })); };
  const name = el => { const t = (el.getAttribute('aria-label') || el.innerText || el.value || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 40); return '<' + el.tagName.toLowerCase() + (el.id ? ' id=' + el.id : el.className && typeof el.className === 'string' ? ' class=' + el.className.split(' ')[0] : '') + '>' + (t ? ' „' + t + '“' : ''); };
  const W = document.documentElement.clientWidth, all = [...document.body.querySelectorAll('*')].slice(0, 4000);
  if (document.documentElement.scrollWidth > W + 1) {
    // Wer ist schuld? Ein Kasten, sonst Text, der aus seinem Kasten läuft, sonst Schmuck (::before) oder etwas Unsichtbares. Was ein Vorfahr abschneidet, macht die Seite nicht breiter
    const zu = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible' && p.getBoundingClientRect().right <= W + 1) return true; return false; }, frei = all.filter(e => !zu(e)), raus = e => e.getBoundingClientRect().right > W + 1;
    let wide = frei.filter(e => vis(e) && raus(e)).slice(0, 3).map(name);
    if (!wide.length) wide = frei.filter(e => [...e.childNodes].some(n => { if (n.nodeType !== 3 || !n.data.trim()) return false; const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].some(q => q.right > W + 1); })).slice(0, 3).map(e => name(e) + ' (Text läuft hinaus: kleiner setzen oder umbrechen lassen)');
    if (!wide.length) wide = frei.filter(raus).slice(0, 3).map(e => name(e) + (/absolute|fixed/.test(getComputedStyle(e).position) ? ' (unsichtbar, absolut gesetzt: left:0 im passenden Kasten angeben)' : ' (unsichtbar)'));
    if (!wide.length) wide = frei.filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).overflowX === 'visible' && ![...e.children].some(k => k.scrollWidth > k.clientWidth + 1 && k.clientWidth)).slice(0, 3).map(e => name(e) + (['::before', '::after'].some(x => getComputedStyle(e, x).content !== 'none') ? ' (sein ::before oder ::after ragt hinaus)' : ' (Inhalt ragt hinaus)'));
    out.push({ k: 'breit', hard: true, text: 'Seite ist bei ' + W + 'px breiter als der Bildschirm (' + document.documentElement.scrollWidth + 'px): ' + wide.join(', ') });
  }
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), memo = {};
  const rgba = c => memo[c] || (cx.clearRect(0, 0, 1, 1), cx.fillStyle = '#000', cx.fillStyle = c, cx.fillRect(0, 0, 1, 1), memo[c] = [...cx.getImageData(0, 0, 1, 1).data].map((v, i) => i === 3 ? v / 255 : v));
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  // Liegt unter dem Text eine Fläche oder ein Foto, das nicht sein Vorfahr ist (etwa ein Brett als eigenes Element), gilt deren Farbe, nicht die des Kastens: keine Aussage
  const unterlegt = el => { const w = document.createRange(); w.selectNodeContents(el); const r = w.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return all.some(e => { if (e === el || e.contains(el) || el.contains(e)) return false; const q = e.getBoundingClientRect(); if (q.left > x || q.right < x || q.top > y || q.bottom < y) return false; const c = getComputedStyle(e); return c.position !== 'fixed' && (/^(IMG|VIDEO|CANVAS|PICTURE)$/.test(e.tagName) || c.backgroundImage !== 'none' || rgba(c.backgroundColor)[3] > .1) && vis(e); }); };
  let low = [], small = [], clip = [], chars = 0, tiny = 0;
  for (const el of all) {
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!own || el.closest('svg,script,style,noscript,option') || !vis(el)) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize); chars += el.textContent.trim().length;
    if (size < 11) small.push(name(el)); if (size < 14) tiny += el.textContent.trim().length;
    if ((s.overflow === 'hidden' || s.overflowX === 'hidden') && s.textOverflow !== 'ellipsis' && !/^(inset|rect)/.test(s.clipPath + s.clip) && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 2) clip.push(name(el));
    // Hintergrund einsammeln; Bild, Verlauf oder Überlagerung macht die Messung unsicher, dann keine Aussage
    let bg = [0, 0, 0, 0], sure = !el.closest(':disabled,[aria-disabled="true"]') && s.backgroundClip !== 'text' && s.webkitBackgroundClip !== 'text', stack = [];
    for (let p = el; p && sure; p = p.parentElement) { const q = getComputedStyle(p); if (q.backgroundImage !== 'none' || Number(q.opacity) < 1 || q.mixBlendMode !== 'normal') { sure = false; break; } const c = rgba(q.backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] === 1) break; if (/absolute|fixed/.test(q.position)) { sure = false; break; } }
    if (!sure) continue;
    bg = stack.reverse().reduce((b, c) => over(c, b), [255, 255, 255, 1]);
    const a = lum(over(rgba(s.color), bg)), b = lum(bg), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), big = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    if (k < (big ? 3 : 4.5) - .05 && !unterlegt(el)) low.push(name(el) + ' ' + k.toFixed(1) + ':1');
  }
  if (chars < 20) out.push({ k: 'leer', hard: true, text: 'Seite zeigt fast nichts, weder Text noch Bild' });
  if (low.length) out.push({ k: 'kontrast', hard: low.length > 3, text: 'Zu wenig Kontrast (' + low.length + ' Stellen): ' + low.slice(0, 5).join(', ') });
  if (small.length) out.push({ k: 'klein', text: 'Schrift unter 11px (' + small.length + ' Stellen): ' + small.slice(0, 4).join(', ') });
  if (chars > 200 && tiny / chars > .3) out.push({ k: 'dicht', text: Math.round(tiny / chars * 100) + '% des Textes ist kleiner als 14px. Größer setzen und dafür Nebensächliches weglassen' });
  if (clip.length) out.push({ k: 'schnitt', text: 'Text wird abgeschnitten: ' + clip.slice(0, 4).join(', ') });
  const ctl = all.filter(e => e.matches('button,[role=button],[role=tab],a[href],input,select,textarea') && vis(e));
  if (phone) { const t = ctl.filter(e => { if (getComputedStyle(e).display === 'inline') return false; const r = (e.closest('label') || e).getBoundingClientRect(); return r.height < 36 || r.width < 24; }).map(name); if (t.length) out.push({ k: 'tippen', text: 'Am Handy zu klein zum Tippen (' + t.length + '): ' + t.slice(0, 4).join(', ') }); }
  const mute = ctl.filter(e => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || (e.innerText || '').trim() || e.querySelector('img[alt]:not([alt=""]),[aria-label],svg title') || (e.labels && e.labels.length) || e.placeholder || /submit|button|hidden/.test(e.type) && e.value)).map(name);
  if (mute.length) out.push({ k: 'name', text: 'Bedienelement ohne Beschriftung: ' + mute.slice(0, 4).join(', ') });
  if (/lorem ipsum/i.test(document.body.innerText)) out.push({ k: 'lorem', hard: true, text: 'Lorem ipsum im Text' });
  return out;
}

// Läuft in der geprüften Seite: Text, der auf anderem Text liegt oder halb verdeckt ist
function overlap(phone) {
  const vis = el => !el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }), kurz = t => '„' + t.trim().replace(/\s+/g, ' ').slice(0, 32) + '“';
  const fest = el => { for (let p = el; p && p !== document.documentElement; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return true; return false; };
  const st = document.createElement('style'); st.textContent = '*{pointer-events:auto!important}'; document.head.append(st);
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), deckt = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return cx.getImageData(0, 0, 1, 1).data[3] > 150; };
  const T = [], w = document.createTreeWalker(document.body, 4), x0 = scrollX, y0 = scrollY;
  for (let n; T.length < 900 && (n = w.nextNode());) {
    const el = n.parentElement; if (!n.data.trim() || el.closest('script,style,noscript,option,textarea,select,[aria-hidden="true"]') || !vis(el) || fest(el)) continue;
    const g = document.createRange(); g.selectNodeContents(n); const size = parseFloat(getComputedStyle(el).fontSize);
    for (const r of [...g.getClientRects()].slice(0, 6)) { let rolle = null;
      const d = Math.max(0, (r.height - size * .72) / 2), b = { l: r.left, r: r.right, t: r.top + d, b: r.bottom - d }; // nur die Buchstaben, nicht der Zeilenabstand
      for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflow !== 'visible' && s.display !== 'inline') { const q = p.getBoundingClientRect(); if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1 && (b.t < q.top || b.b > q.bottom)) rolle = p; b.l = Math.max(b.l, q.left); b.r = Math.min(b.r, q.right); b.t = Math.max(b.t, q.top); b.b = Math.min(b.b, q.bottom); } }
      if (b.r - b.l > 6 && b.b - b.t > 4) T.push({ el, n, b, rolle });
    }
  }
  const out = new Set(), fremd = (a, b) => a !== b && !a.contains(b) && !b.contains(a);
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], c = T[j]; if (a.n === c.n || !fremd(a.el, c.el)) continue;
    const x = Math.min(a.b.r, c.b.r) - Math.max(a.b.l, c.b.l), y = Math.min(a.b.b, c.b.b) - Math.max(a.b.t, c.b.t); if (x > 3 && y > 3) out.add(kurz(a.n.data) + ' und ' + kurz(c.n.data)); }
  // Text, der seitlich aus seinem Kasten ragt
  const raus = new Set();
  for (const t of T) for (let p = t.el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'inline' || s.display === 'contents') continue; if (p !== t.el && /absolute|fixed/.test(getComputedStyle(t.el).position)) break;
    const rand = parseFloat(s.borderRightWidth) > 0 && s.borderRightStyle !== 'none' && deckt(s.borderRightColor); if (!rand && !deckt(s.backgroundColor)) continue;
    const q = p.getBoundingClientRect(); if (q.width > 20 && (t.b.r > q.right + 3 || t.b.l < q.left - 3)) raus.add(kurz(t.n.data)); break; }
  // Handy: lange Strecke, auf der rechts mehr als ein Drittel leer bleibt
  let halb = 0;
  if (phone) { const W = document.documentElement.clientWidth, S = [];
    const zeig = (l, r, t, b) => { for (let i = Math.max(0, Math.floor((t + scrollY) / 40)); i <= Math.floor((b + scrollY) / 40) && i < 200; i++) { S[i] = S[i] || [W, 0]; S[i][0] = Math.min(S[i][0], l); S[i][1] = Math.max(S[i][1], r); } };
    // Es zählt der Kasten, nicht die Zeile: kurze Zeilen (Telefon, Uhrzeit) in einem breiten Kasten sind normal, ein schmaler Kasten ist der Fehler
    T.forEach(t => { let p = t.el; while (p && p !== document.body && /^inline/.test(getComputedStyle(p).display)) p = p.parentElement; const q = p && p.getBoundingClientRect(); zeig(t.b.l, q ? Math.max(t.b.r, Math.min(q.right, W)) : t.b.r, t.b.t, t.b.b); });
    for (const e of [...document.body.querySelectorAll('*')].slice(0, 4000)) { if (e.closest('svg') && e.tagName !== 'svg') continue; const q = e.getBoundingClientRect(); if (q.width < 4 || q.height < 4 || !vis(e) || fest(e)) continue; const s = getComputedStyle(e);
      if (/^(svg|img|canvas|input|select|textarea|button)$/i.test(e.tagName) || parseFloat(s.borderRightWidth) > 0 && deckt(s.borderRightColor) || (deckt(s.backgroundColor) || s.backgroundImage !== 'none') && q.width < W * .97) zeig(q.left, q.right, q.top, q.bottom); }
    let lauf = 0, voll = 0; for (let i = 0; i < S.length; i++) { if (!S[i]) { if (lauf) voll++; if (voll > 3) lauf = voll = 0; continue; } voll = 0; lauf = S[i][1] < W * .66 ? lauf + 1 : 0; halb = Math.max(halb, lauf * 40); } }
  const H = innerHeight, hoch = Math.min(document.documentElement.scrollHeight, H * 6);
  for (let y = 0; y < hoch; y += H * .8) { scrollTo({ top: y, behavior: 'instant' }); const dy = scrollY - y0;
    for (const t of T) { const a = t.b.t - dy, b = t.b.b - dy; if (t.fertig || a < 2 || b > H - 2) continue; t.fertig = true; let zu = 0, alle = 0, wer = null;
      for (const fy of [.05, .5, .95]) for (const fx of [.03, .25, .5, .75, .97]) { const e = document.elementFromPoint(t.b.l + (t.b.r - t.b.l) * fx, a + (b - a) * fy); alle++; if (!e || !fremd(e, t.el) || e.closest('svg') || fest(e) || t.rolle && !t.rolle.contains(e)) continue; // am Rand einer rollenden Liste angeschnitten: man rollt weiter, die Leiste daneben verdeckt nichts
       
        for (let p = e; p && !p.contains(t.el); p = p.parentElement) { const s = getComputedStyle(p); if (Number(s.opacity) > .6 && (deckt(s.backgroundColor) || /url|gradient/.test(s.backgroundImage))) { zu++; wer = e; break; } } }
      const doppelt = zu > 1 && (wer.textContent || '').replace(/\s+/g, ' ').includes(t.n.data.trim().replace(/\s+/g, ' ')); // dieselben Wörter noch einmal deckungsgleich darüber: gewollter Farbwechsel, kein Versehen
      if (zu > 1 && zu < alle && !doppelt) out.add(kurz(t.n.data) + ' halb verdeckt' + ((wer.innerText || '').trim() ? ' von ' + kurz(wer.innerText) : '')); } }
  st.remove(); scrollTo({ top: y0, left: x0, behavior: 'instant' });
  const l = [...out], m = [...raus], erg = [];
  if (l.length) erg.push({ k: 'ueberlappt', hard: l.length > 2, text: 'Text überlappt (' + l.length + ' Stellen): ' + l.slice(0, 5).join(', ') });
  if (m.length) erg.push({ k: 'raus', hard: m.length > 2, text: 'Text ragt aus seinem Kasten (' + m.length + ' Stellen): ' + m.slice(0, 5).join(', ') });
  // Gleiche Geschwister, die Zeile für Zeile weiter einrücken: sieht nach Fehler aus. Mittig gesetzte, kürzer werdende Zeilen sind keine Treppe
  const treppe = [...document.querySelectorAll('body *')].slice(0, 4000).find(p => { const k = [...p.children].filter(e => vis(e) && e.innerText && e.innerText.trim()); if (k.length < 3 || k.length > 12 || k.some(e => e.tagName !== k[0].tagName) || p.closest('svg,pre')) return false;
    const r = k.map(e => { const w = document.createRange(); w.selectNodeContents(e); return w.getBoundingClientRect(); }); return r.some(q => Math.abs(q.left + q.right - r[0].left - r[0].right) > 6) && r.every((q, i) => !i || q.top >= r[i - 1].bottom - 2 && q.left - r[i - 1].left > 5 && q.left - r[i - 1].left < 120); });
  if (treppe) erg.push({ k: 'treppe', hard: true, text: 'Die Einträge ab ' + kurz(treppe.innerText) + ' rücken Zeile für Zeile weiter nach rechts. Das wirkt wie ein Fehler: alle auf dieselbe linke Kante' });
  if (halb >= 400) erg.push({ k: 'halbleer', hard: true, text: 'Auf ' + halb + 'px Höhe bleibt rechts mehr als ein Drittel der Breite leer. Inhalt auf die volle Breite bringen' });
  return erg;
}

// Knopf, der alle Beispiele auf einmal wegnimmt
const LEEREN = /(beispiel|demo|muster|alles|alle\s|liste|einträge|daten).*(leer|lösch|entfern|weg|räum)|(leer|lösch|entfern)\S*\s.*(beispiel|alles|alle\s)|leer(en|er|e)?\s.*(start|anfang|beginn)/i;
// Läuft in der geprüften Seite: jedes Bedienelement anklicken und schauen, ob sich etwas tut
async function clicker(leeren) {
  const wait = ms => new Promise(r => setTimeout(r, ms)), noisy = new Set(), t0 = performance.now(); let on = false, fuellt = false, hit = 0;
  const key = m => m.type === 'attributes' ? m.target : m.target.nodeType === 3 ? m.target.parentNode : m.target;
  const seen = ms => fuellt || ms.forEach(m => { if (on) { if (!noisy.has(key(m))) hit++; } else noisy.add(key(m)); });
  const mo = new MutationObserver(seen);
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  await wait(1200); seen(mo.takeRecords()); // Was sich von allein bewegt (Uhr, Animation), zählt später nicht
  const vis = e => e.isConnected && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const state = () => { const f = document.activeElement; let h = (window.__tat || 0) + ',' + scrollX + ',' + scrollY + ',' + location.hash + (f ? f.tagName + f.id + f.name : ''); document.querySelectorAll('input,select,textarea').forEach(e => h += '|' + e.value + e.checked); document.querySelectorAll('dialog,details').forEach(e => h += e.open); document.querySelectorAll('canvas').forEach(c => { try { h += c.width * c.height < 4e6 ? (d => d.length + '.' + [...Array(9)].map((x, i) => d[Math.floor(d.length * (i + .5) / 9)]).join(''))(c.toDataURL()) : ''; } catch (e) {} }); return h; };
  const name = e => String(e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40), dead = [], done = new Set(); let n = 0, formular = '';
  // Ganzer Druck wie mit Maus oder Finger. Den künstlichen Zeiger kann die Seite nicht festhalten, das ist kein Fehler der Seite
  const druck = e => { const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, isPrimary: true, button: 0, view: window }, P = Element.prototype, halt = P.setPointerCapture, los = P.releasePointerCapture;
    P.setPointerCapture = function (i) { try { halt.call(this, i); } catch (x) {} }; P.releasePointerCapture = function (i) { try { los.call(this, i); } catch (x) {} };
    try { for (const [K, t] of [[PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup'], [MouseEvent, 'click']]) e.dispatchEvent(new K(t, o)); } finally { P.setPointerCapture = halt; P.releasePointerCapture = los; } };
  const zeilen = () => new Set(document.body.innerText.split('\n').map(t => t.trim()).filter(Boolean));
  // Leere Felder mit Testwerten füllen, damit auch das Absenden wirklich ausprobiert wird
  const fuell = f => { if (f.disabled || f.readOnly || !vis(f)) return; const y = f.type;
    if (y === 'checkbox') { if (f.required && !f.checked) f.click(); return; }
    if (f.value || !/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) || /radio|file|hidden|submit|button|reset|image/.test(y)) return;
    if (f.tagName === 'SELECT') { const o = [...f.options].find(o => o.value && !o.disabled); if (!o) return; f.value = o.value; }
    else { const heute = new Date(Date.now() + 864e5).toISOString(), art = (f.name + f.id + f.placeholder + f.autocomplete).toLowerCase(); f.value = y === 'email' || /mail/.test(art) ? 'test@beispiel.de' : y === 'tel' || /tel|mobil|handy/.test(art) ? '0171 2345678' : y === 'number' ? f.min || '1' : y === 'date' ? heute.slice(0, 10) : y === 'time' ? '10:00' : y === 'url' ? 'https://beispiel.de' : /plz|postal/.test(art) ? '50674' : 'Test Kunde'; }
    f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); };
  // Nach jedem Klick neu suchen: viele Seiten bauen ihre Knöpfe dabei neu auf, neue Ansichten und Dialoge kommen so auch dran
  const zuletzt = new RegExp(leeren, 'i'); // Alles leeren kommt am Schluss dran, sonst fehlt den übrigen Knöpfen der Inhalt
  const next = () => { const nr = {}; let spaet = null; for (const e of document.querySelectorAll('button,[role=button],[role=tab],[role=switch],a[href],summary,input[type=checkbox],input[type=radio]')) {
    const l = e.tagName + '|' + e.id + '|' + name(e), k = l + '|' + (nr[l] = (nr[l] || 0) + 1);
    if (!done.has(k) && vis(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true') { if (zuletzt.test(name(e))) { spaet = spaet || [k, e]; continue; } done.add(k); return e; } }
    if (spaet) { done.add(spaet[0]); return spaet[1]; } };
  {
    for (let e; n < 60 && performance.now() - t0 < 20000 && (e = next());) { n++;
      const href = e.getAttribute('href') || ''; if (/^(mailto|tel):/.test(href)) continue;
      const active = ['aria-selected', 'aria-pressed', 'aria-checked'].some(a => e.getAttribute(a) === 'true') || (e.getAttribute('aria-current') || 'false') !== 'false' || (e.type === 'radio' && e.checked) || /(^|[\s_-])(active|aktiv|selected|current|is-on|on)([\s_-]|$)/i.test(typeof e.className === 'string' ? e.className : '');
      const form = e.form; if (form && e.type === 'submit') { fuellt = true; [...form.elements].forEach(fuell); await wait(60); fuellt = false; // Hinweise, die beim Tippen mitlaufen, sind kein Eigenleben der Seite
        if (!e.isConnected || !form.noValidate && !form.checkValidity()) continue; }
      const label = name(e), a = state(), kr = e.getBoundingClientRect(); console.debug('__klick ' + label, (kr.left + kr.width / 2) / innerWidth, (kr.top + kr.height / 2 + scrollY) / innerHeight); mo.takeRecords(); hit = 0; on = true;
      // Nachricht an den Betrieb: Hier ist nichts angeschlossen, also darf danach nirgends „gesendet“ oder „Danke“ stehen
      const post = form && e.type === 'submit' && !formular && (form.matches('[data-kontakt]') || form.querySelector('textarea,input[type=email]')), vorText = post && zeilen();
      try { e.click(); } catch (x) {}
      if (post) for (let i = 0; i < 9 && !formular; i++) { await wait(200); formular = [...zeilen()].find(t => !vorText.has(t) && /gesendet|verschickt|abgeschickt|angekommen|eingegangen|erhalten|übermittelt|(vielen )?dank|melden uns/i.test(t) && !/nicht|kein|vorschau|fehl/i.test(t)) || ''; if (!i && [...zeilen()].some(t => !vorText.has(t) && /nichts|nicht|vorschau/i.test(t))) break; }
      await wait(130); seen(mo.takeRecords()); if (!hit && state() === a) { await wait(350); seen(mo.takeRecords()); }
      let tot = !hit && state() === a && !active && !(e.target === '_blank' && /^https?:/i.test(href)); // neue Tabs sind hier gesperrt
      // Ein Sprung zu einer Stelle, die schon im Bild ist, sieht wie nichts aus: einmal von oben und ohne Fokus wiederholen
      if (tot && e.isConnected && (scrollY || document.activeElement !== document.body)) { on = false; if (document.activeElement) document.activeElement.blur(); scrollTo({ top: 0, behavior: 'instant' }); await wait(250); mo.takeRecords(); hit = 0; on = true; const b = state(); try { e.click(); } catch (x) {} await wait(400); seen(mo.takeRecords()); tot = !hit && state() === b; }
      // Manche Flächen hören nur auf Drücken und Loslassen, nicht auf click
      if (tot && e.isConnected && vis(e)) { on = false; await wait(60); mo.takeRecords(); hit = 0; on = true; const b = state(); druck(e); await wait(400); seen(mo.takeRecords()); tot = !hit && state() === b; }
      if (tot) dead.push(label);
      on = false;
    }
  }
  // Spielfelder, Karten, Zeichenflächen: alles, was sich als anklickbar zeigt, ohne ein Knopf zu sein. Findet Fehler; ob nichts passieren darf, weiß nur die Seite.
  const weich = [...document.querySelectorAll('body *')].slice(0, 4000).filter(e => { const p = e.parentElement; return getComputedStyle(e).cursor === 'pointer' && vis(e) && !e.closest('button,a,label,input,select,summary,[role=button],[role=tab],[role=switch]') && !e.querySelector('button,a,input') && !(p && p !== document.body && getComputedStyle(p).cursor === 'pointer'); });
  const probe = weich.length > 14 ? weich.filter((e, i) => i % Math.ceil(weich.length / 14) === 0) : weich;
  for (const e of probe) { if (performance.now() - t0 > 24000) break; if (!e.isConnected) continue; const r = e.getBoundingClientRect(); n++;
    console.debug('__klick ' + (name(e) || 'Fläche'), (r.left + r.width / 2) / innerWidth, (r.top + r.height / 2 + scrollY) / innerHeight);
    druck(e);
    await wait(90); }
  mo.disconnect(); return { n, dead, formular: formular.slice(0, 80) };
}

// Speicher der geprüften Seite. Ohne Inhalt ist er gesperrt wie in der Vorschau, merkt sich aber, was die Seite sichern wollte. Mit Inhalt verhält er sich wie auf dem Gerät des Nutzers.
function speicher(inhalt) {
  const m = new Map(Object.entries(inhalt || {})), sp = window.__sp = { erst: {}, lang: {}, m }, zu = () => { throw new DOMException('Speicher gesperrt', 'SecurityError'); };
  const set = (k, v) => { k = String(k); v = String(v); if (!(k in sp.erst)) sp.erst[k] = v; if (!(k in sp.lang) || v.length > sp.lang[k].length) sp.lang[k] = v; if (!inhalt) zu(); m.set(k, v); };
  const api = { getItem: k => (inhalt ? m.has(String(k)) ? m.get(String(k)) : null : zu()), setItem: set, removeItem: k => { inhalt ? m.delete(String(k)) : zu(); }, clear: () => { inhalt ? m.clear() : zu(); }, key: i => (inhalt ? [...m.keys()][i] || null : zu()) };
  const s = new Proxy(api, { get: (t, k) => (k in t ? t[k] : k === 'length' ? inhalt ? m.size : zu() : typeof k === 'string' ? inhalt ? m.get(k) : zu() : undefined), set: (t, k, v) => { set(k, v); return true; }, deleteProperty: (t, k) => { t.removeItem(k); return true; }, has: (t, k) => k in t || m.has(k), ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => (m.has(k) ? { value: m.get(k), enumerable: true, configurable: true, writable: true } : undefined) });
  Object.defineProperty(window, 'localStorage', { configurable: true, get: () => s });
}
// Listen im Gespeicherten: alle Felder mit Objekten darin, auch verschachtelt
const listen = (x, t = 0) => (!x || typeof x !== 'object' || t > 3 ? [] : (Array.isArray(x) && x.some(e => e && typeof e === 'object' && !Array.isArray(e)) ? [x] : []).concat(...Object.values(x).map(v => listen(v, t + 1))));
const lies = v => { try { return JSON.parse(v); } catch (e) { return undefined; } };
// Einzelne Einträge kaputt machen, die guten bleiben: leer, falsche Art, alle Felder leer, alle Felder von falscher Art
function beschaedigt(v) {
  const d = lies(v), l = listen(d); if (!l.length) return null;
  l.forEach(a => { const g = a.find(e => e && typeof e === 'object' && !Array.isArray(e)), mit = w => Object.fromEntries(Object.keys(g).map(k => [k, w])); a.unshift(null, 'kaputt', {}, mit(null), mit({})); });
  return JSON.stringify(d);
}
// Läuft in der geprüften Seite: den Knopf zum Leeren suchen und drücken, eine Nachfrage bestätigen
async function leermachen(muster) {
  const re = new RegExp(muster, 'i'), wait = ms => new Promise(r => setTimeout(r, ms)), alle = () => [...document.querySelectorAll('button,[role=button],a[href],[role=menuitem]')], text = e => String(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' '), sicht = e => !!e.getClientRects().length;
  const b = alle().filter(e => re.test(text(e)) && text(e).length < 60).sort((x, y) => /beispiel/i.test(text(y)) - /beispiel/i.test(text(x)) || sicht(y) - sicht(x))[0]; if (!b) return { da: false };
  const vor = new Set(alle().filter(sicht).map(text)); b.click(); await wait(200);
  const ja = alle().find(e => sicht(e) && (!vor.has(text(e)) || e.closest('dialog[open],[role=dialog],[role=alertdialog]')) && /^(ja|ok|leeren|alles|alle|löschen|entfernen|wirklich|bestätig|beispiele)/i.test(text(e)) && !/rückgängig|abbrech|behalten/i.test(text(e)));
  if (ja) { ja.click(); await wait(200); }
  return { da: true, name: text(b).slice(0, 40), m: Object.fromEntries(window.__sp.m), text: document.body.innerText };
}

// Läuft vor der geprüften Seite: 3D-Zeichnungen behalten ihr Bild, sonst sieht der Klicktest dort immer eine leere Fläche und hält jeden Knopf für tot
function leinwand() { const P = HTMLCanvasElement.prototype, alt = P.getContext; P.getContext = function (art, o) { return alt.call(this, art, /webgl/.test(art) ? Object.assign({}, o, { preserveDrawingBuffer: true }) : o); }; }
// Läuft vor der geprüften Seite: Dateiauswahl, Speichern und Teilen öffnen nur ein Fenster des Geräts. In der Seite ändert sich dabei nichts, der Knopf ist trotzdem nicht tot
function still() { const P = HTMLElement.prototype, alt = P.click, tat = () => { window.__tat++; }, datei = e => e instanceof HTMLInputElement && e.type === 'file' && !e.disabled;
  P.click = function () { if (datei(this)) return tat(); if (this instanceof HTMLAnchorElement && this.hasAttribute('download') && this.hasAttribute('href')) tat(); return alt.call(this); };
  const I = HTMLInputElement.prototype, zeig = I.showPicker; if (zeig) I.showPicker = function () { return datei(this) ? tat() : zeig.call(this); };
  ['showOpenFilePicker', 'showSaveFilePicker'].forEach(k => { if (window[k]) window[k] = () => { tat(); return Promise.reject(new DOMException('Abgebrochen', 'AbortError')); }; });
  try { Object.defineProperty(navigator, 'share', { configurable: true, value: () => { tat(); return Promise.resolve(); } }); } catch (e) {} }
// Läuft in der geprüften Seite: Gibt es eine große Zeichenfläche, und ist darauf schon etwas zu sehen? null: keine, false: noch leer, true: gezeichnet
function gezeichnet() {
  const k = document.createElement('canvas'), x = k.getContext('2d', { willReadFrequently: true }); k.width = 48; k.height = 32;
  const l = [...document.querySelectorAll('canvas')].filter(e => { const r = e.getBoundingClientRect(), w = Math.min(innerWidth, r.right) - Math.max(0, r.left), h = Math.min(innerHeight, r.bottom) - Math.max(0, r.top); return w > 0 && h > 0 && w * h > innerWidth * innerHeight * .12 && e.width && e.height && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })); });
  return l.length ? l.some(e => { try { x.clearRect(0, 0, 48, 32); x.drawImage(e, 0, 0, 48, 32); const d = x.getImageData(0, 0, 48, 32).data; for (let i = 4; i < d.length; i++) if (Math.abs(d[i] - d[i % 4]) > 6) return true; return false; } catch (z) { return true; } }) : null;
}

// Einmalige Übergänge sofort zu Ende bringen, damit kein Foto halb eingeblendete Inhalte zeigt. Endlose laufen weiter.
function ausklingen() { document.getAnimations().forEach(a => { try { a.finish(); } catch (e) {} }); }

// Zeigt das Foto etwas außer Hintergrund? Ein Spiel kann fast ohne Wörter auskommen. Es zählt, was sich deutlich vom Grund abhebt und Kanten hat, ein Farbverlauf allein ist nichts
function etwasZuSehen(bild) {
  const k = bild.resize({ width: 160, quality: 'good' }), { width: W, height: H } = k.getSize(), d = k.toBitmap(), zahl = new Map(), ab = (i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]); let grund = 0, meist = 0, anders = 0, kanten = 0;
  for (let i = 0; i < W * H * 4; i += 4) { const f = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4, n = (zahl.get(f) || 0) + 1; zahl.set(f, n); if (n > meist) { meist = n; grund = i; } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (ab(i, grund) > 60) anders++; if (x && ab(i, i - 4) > 45 || y && ab(i, i - W * 4) > 45) kanten++; }
  return anders / (W * H) > .03 && kanten > 40;
}

// Wie voll ist der erste Bildschirm?
function dichte() {
  const vis = el => !el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }), g = new Set(); let woerter = 0;
  const w = document.createTreeWalker(document.body, 4), da = r => r.width > 1 && r.height > 1 && r.top < innerHeight - 20 && r.bottom > 0 && r.left < innerWidth && r.right > 0;
  for (let n; (n = w.nextNode());) { const el = n.parentElement; if (!n.data.trim() || el.closest('script,style,noscript,option') || !vis(el)) continue; const r = document.createRange(); r.selectNodeContents(n); if (!da(r.getBoundingClientRect())) continue; woerter += n.data.trim().split(/\s+/).length; g.add(Math.round(parseFloat(getComputedStyle(el).fontSize))); }
  const px = e => parseFloat(getComputedStyle(e).fontSize), h1 = [...document.querySelectorAll('h1')].filter(e => vis(e) && da(e.getBoundingClientRect())).map(px), h2 = [...document.querySelectorAll('h2')].filter(vis).map(px);
  return { h1: h1.length ? Math.round(Math.max(...h1)) : 0, h2: h2.length ? Math.round(Math.max(...h2)) : 0, woerter, groessen: g.size, knoepfe: [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')].filter(e => vis(e) && da(e.getBoundingClientRect())).length };
}
// Die Seite bleibt per „sandbox“ ohne eigenen Speicher, genau wie später in der Vorschau.
// Seiten über ein eigenes Schema laden: data:-Adressen dürfen höchstens 2 MB haben, mit Fotos ist das zu wenig
let ses = null, zahl = 0, zu = null; const seiten = new Map();
function isolated() {
  if (ses) return ses; ses = session.fromPartition('pruefung');
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(data|blob|about|devtools|pruefseite):/i.test(d.url) }));
  ses.protocol.handle('pruefseite', q => { const t = seiten.get(q.url.replace(/^pruefseite:\/*/, '').replace(/[/?#].*$/, '')); return new Response(t || '', { status: t ? 200 : 404, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': 'sandbox allow-scripts allow-forms allow-modals allow-popups' } }); });
  zu = ses.setProxy({ proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' }).catch(() => {}); // auch WebRTC über TCP kommt nicht hinaus
  ses.setPermissionRequestHandler((w, p, cb) => cb(false)); ses.on('will-download', e => e.preventDefault()); return ses;
}
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };
const WEIGHT = { hard: 18, soft: 5, haengt: 60 };

async function run(html, signal, on = () => {}) {
  const issues = [], shots = [], errs = new Set(), blocked = new Set(), checks = { klicks: 0, groessen: 0, bilder: 0 };
  const add = i => { if (!issues.some(x => x.text === i.text)) issues.push(i); };
  const nr = 's' + (++zahl), page = (dark, inhalt) => { seiten.set(nr, html.replace(/<html([^>]*)>/i, (m, a) => '<html' + a.replace(/\sdata-theme=("[^"]*"|'[^']*')/i, '') + ' data-theme="' + (dark ? 'dark' : 'light') + '">').replace(/<head(\s[^>]*)?>/i, m => m + '<script>window.__dlg=[];["alert","confirm","prompt"].forEach(function(k){window[k]=function(){window.__dlg.push(k);return k==="confirm"}});[[Element.prototype,"requestFullscreen"],[window,"print"]].forEach(function(x){window.__tat=0;x[0][x[1]]=function(){window.__tat++;return Promise.resolve()}});(' + leinwand + ')();(' + still + ')();' + (inhalt === undefined ? '' : '(' + speicher + ')(' + JSON.stringify(inhalt).replace(/</g, '\\u003c') + ')') + '</script>')); return 'pruefseite://' + nr; };
  const w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { session: isolated(), sandbox: true, contextIsolation: true, nodeIntegration: false, offscreen: true, backgroundThrottling: false, disableDialogs: true } });
  const c = w.webContents, kill = () => { seiten.delete(nr); if (!w.isDestroyed()) w.destroy(); };
  if (signal) signal.addEventListener('abort', kill, { once: true });
  try {
    c.setAudioMuted(true); c.setWindowOpenHandler(() => ({ action: 'deny' }));
    c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); // WebRTC läuft an der Netzsperre vorbei
    // Anrufen und Mail schreiben verlassen die Seite nicht, sie sind das, was der Knopf tun soll
    let first = true; c.on('will-navigate', e => { e.preventDefault(); if (/^(tel|mailto|sms):/i.test(String(e.url || ''))) return void c.executeJavaScript('window.__tat++;0').catch(() => {}); if (!first) add({ k: 'weg', hard: true, text: 'Ein Link oder Formular verlässt die Seite: ' + String(e.url || '').slice(0, 80) }); });
    c.on('will-prevent-unload', e => e.preventDefault());
    await zu; await limit(c.loadURL('about:blank'), 12000); c.debugger.attach('1.3'); const cdp = (m, p) => limit(c.debugger.sendCommand(m, p), 12000);
    c.debugger.on('message', (e, m, p) => {
      if (m === 'Runtime.consoleAPICalled' && p.args[0] && /^__klick /.test(p.args[0].value)) on({ doing: (w => (/^[A-Z][A-Z0-9]*$/.test(w) && /^(INPUT|TEXTAREA|SELECT|BUTTON|A|DIV|LI|LABEL|SUMMARY|SPAN)$/.test(w) ? (/^(INPUT|TEXTAREA|SELECT)$/.test(w) ? 'Probiert ein Feld aus' : 'Klickt sich durch') : 'Klickt „' + w + '“'))(p.args[0].value.slice(8, 48)), punkt: p.args[1] ? [p.args[1].value, p.args[2].value] : null });
      if (m === 'Runtime.exceptionThrown') { const d = p.exceptionDetails; errs.add(((d.exception && d.exception.description) || d.text || '').split('\n')[0].slice(0, 160) + (d.lineNumber != null ? ' (Zeile ' + (d.lineNumber + 1) + ')' : '')); }
      if (m === 'Network.requestWillBeSent' && /^(https?|file|wss?):/i.test(p.request.url)) blocked.add(p.request.url.slice(0, 90));
    });
    await cdp('Runtime.enable'); await cdp('Network.enable'); await cdp('Page.enable');
    const js = (f, arg, ms) => limit(c.executeJavaScript('(' + f + ')(' + JSON.stringify(arg === undefined ? null : arg) + ')', true), ms || 8000);
    const open = async (W, H, mobile, dark, inhalt) => {
      w.setContentSize(W, H); // Fenster und Foto müssen gleich groß sein, siehe nimm
      await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile });
      first = true; await limit(c.loadURL(page(dark, inhalt)), 12000); first = false;
      await js('async()=>{const h=document.documentElement.scrollHeight;for(let y=0;y<h&&y<8000;y+=500){scrollTo(0,y);await new Promise(r=>setTimeout(r,16))}scrollTo(0,0);await new Promise(r=>setTimeout(r,250))}'); await js(ausklingen);
      checks.groessen++;
    };
    // Ein Foto je Bildschirm. Ein einziges hohes Foto würde feste Leisten mitten in den Inhalt zeichnen.
    // Genau das Fenster aufnehmen, ohne Ausschnitt und ohne Skala, und erst danach verkleinern. Muss Chromium für das Foto eine andere Größe zeichnen als das Fenster hat,
    // fehlen mit Grafikkarte alle Zeichenflächen (canvas), die gerade stillstehen. Unter Linux ohne Grafikkarte fällt das nicht auf, unter Windows auf GitHub schon (Seite „gemalt“ in test/pruefer.js)
    const nimm = async () => nativeImage.createFromBuffer(Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64'));
    // wenig: Die Seite hat fast keinen Text. Dann entscheidet das erste Foto, ob sie wirklich leer ist
    const shot = async (kind, label, W, H, wenig) => {
      const foto = async (name, klein) => {
        let bild = await nimm();
        // Gezeichnetes darf sich Zeit lassen (Bilder berechnen, Modelle aufbauen): warten, bis etwas zu sehen ist und stillsteht. Bewegt es sich dauernd, reicht ein kurzer Moment
        if (await js(gezeichnet) !== null) for (let t = Date.now(), alt = null; ;) { const da = await js(gezeichnet), jetzt = bild.toBitmap(), z = Date.now() - t; if (z > (checks.leereFlaeche ? 600 : 5000) || da && z > 600 && (z > 1200 || alt && alt.equals(jetzt))) { if (!da) checks.leereFlaeche = true; break; } alt = jetzt; await new Promise(r => setTimeout(r, 250)); bild = await nimm(); }
        if (wenig && !klein && !etwasZuSehen(bild)) add(wenig);
        const s = (W > 1000 ? .8 : 1) * (klein ? .7 : 1), data = (s < 1 ? bild.resize({ width: Math.round(bild.getSize().width * s), quality: 'best' }) : bild).toJPEG(76).toString('base64');
        shots.push({ kind, label: name, data }); checks.bilder++; return data; };
      on({ shot: await foto(label), shotKind: kind, doing: label + ' angesehen' });
      // Die ganze Seite ansehen, nicht nur den Anfang: weiter unten steckten die Fehler, die keiner gesehen hat
      for (let i = 1, alt = 0; kind !== 'dark' && i <= (W > 1000 ? 5 : 3); i++) { const y = await js('i=>{scrollTo({top:innerHeight*.9*i,behavior:"instant"});return scrollY}', i); if (y < alt + H * .25) break; alt = y; await new Promise(r => setTimeout(r, 120)); await js(ausklingen); await foto(label + ', weiter unten (Bildschirm ' + (i + 1) + ')', true); }
      await js('()=>scrollTo({top:0,behavior:"instant"})');
    };
    // Hat die Seite beim Durchklicken etwas gesichert, muss sie damit auch wieder starten: mit heilen, mit einzelnen kaputten und mit unlesbaren Daten
    const gespeichert = async () => {
      const holen = () => js('()=>window.__sp?{erst:__sp.erst,lang:__sp.lang}:null'); let sp = await holen();
      // Manche Seiten merken sich nach dem ersten Fehlschlag, dass der Speicher gesperrt ist, und sichern nichts mehr: dann noch einmal mit offenem Speicher
      if (/localStorage/.test(html) && /JSON\.stringify/.test(html) && !listen(Object.values(sp ? sp.lang : {}).map(lies)).length) { await open(1280, 800, false, false, {}); await js(clicker, LEEREN.source, 30000); sp = await holen(); }
      if (!sp || !Object.keys(sp.lang).length) return; checks.gesichert = Object.keys(sp.lang).length;
      const jeder = f => Object.fromEntries(Object.entries(sp.lang).map(([k, v]) => [k, f(v)])), vorher = new Set(errs), start = async inhalt => {
        const da = new Set(errs); first = true; let hing = false; try { await limit(c.loadURL(page(false, inhalt)), 6000); } catch (e) { hing = true; } first = false; if (hing) return 'reagiert nicht mehr';
        await new Promise(r => setTimeout(r, 250)); const t = await js('()=>document.body.innerText'), f = [...errs].filter(x => !da.has(x)); f.forEach(x => errs.delete(x));
        const wort = t.match(/\b(undefined|NaN|Invalid Date)\b|\[object Object\]/); let leer = t.trim().length < 20; for (let i = 0; leer && i < 12; i++) { if (i) await new Promise(r => setTimeout(r, 250)); leer = !etwasZuSehen(await nimm()); }
        return f[0] || (leer ? 'Seite bleibt leer' : wort ? 'zeigt „' + wort[0] + '“' : ''); };
      on({ doing: 'Prüft gespeicherte Daten' });
      const heil = await start(sp.lang); if (heil) add({ k: 'speicher', hard: true, text: 'Mit den eigenen gespeicherten Daten startet die Seite nicht richtig: ' + heil });
      else if (listen(Object.values(sp.erst).map(lies)).reduce((n, l) => n + l.length, 0) >= 3 && await js('()=>!!document.querySelector("form,textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden])")')) { // schon beim ersten Sichern lagen Einträge drin: Beispiele
        const zahl = m => listen(Object.values(m).map(lies)).reduce((n, l) => n + l.length, 0), worte = [...new Set([].concat(...listen(Object.values(sp.erst).map(lies)).map(l => l.map(e => Object.values(e || {}).find(v => typeof v === 'string' && v.length > 3 && !/^[\d.:T#-]+Z?$/.test(v))))))].filter(Boolean);
        await start({}); const l = await js(leermachen, LEEREN.source); if (!l.da) checks.beispiele = /beispiele?\s+(leeren|entfernen|löschen)/i.test(html) ? 'versteckt' : 'fehlt';
        else if (!Object.keys(l.m).length || zahl(l.m) >= zahl(sp.erst)) checks.beispiele = 'wirkungslos';
        else { const f = await start(l.m), t = await js('()=>document.body.innerText'); checks.beispiele = f ? 'fehler' : worte.filter(w => t.includes(w) && !l.text.includes(w)).length > 1 ? 'zurück' : 'ok'; if (f) add({ k: 'speicher', hard: true, text: 'Nach dem Leeren startet die Seite nicht mehr richtig: ' + f }); }
        [...errs].forEach(x => { if (!vorher.has(x)) { errs.delete(x); add({ k: 'speicher', hard: true, text: 'Fehler beim Leeren: ' + x }); } });
      }
      const teil = jeder(v => beschaedigt(v) || v), f1 = Object.keys(teil).some(k => teil[k] !== sp.lang[k]) && !heil ? await start(teil) : '', f2 = await start(jeder(() => '{"kaputt')) || await start(jeder(() => 'null'));
      if (f1) add({ k: 'speicher', hard: true, text: 'Einzelne beschädigte gespeicherte Einträge stören den Start: ' + f1 + '. Beim Laden jeden Eintrag für sich prüfen (Art und Pflichtfelder), Unbrauchbares weglassen, die guten behalten' });
      if (f2) add({ k: 'speicher', hard: true, text: 'Unlesbare gespeicherte Daten stören den Start: ' + f2 + '. Dann mit dem Anfangszustand beginnen' });
    };
    const farben = () => { const h = document.documentElement; return { thema: h.getAttribute('data-theme'), f: [h, ...document.body.querySelectorAll('*'), document.body].slice(0, 400).map(e => { const s = getComputedStyle(e); return s.color + s.backgroundColor; }).join() }; };
    await open(1280, 800, false, false); checks.dichte = await js(dichte); const pruef = async (phone, vor) => { const l = (await js(audit, phone)).map(i => Object.assign(i, { text: vor + i.text })); l.filter(i => i.k !== 'leer').forEach(add); return l.find(i => i.k === 'leer'); };
    let wenig = await pruef(false, ''); (await js(overlap)).forEach(add); await shot('desktop', 'Desktop hell', 1280, 800, wenig); const hell = await js(farben);
    await open(390, 844, true, false); wenig = await pruef(true, 'Handy: '); (await js(overlap, true)).forEach(i => add(Object.assign(i, { text: 'Handy: ' + i.text }))); await shot('phone', 'Handy hell', 390, 844, wenig);
    await open(1280, 800, false, true); const dunkel = await js(farben);
    if (dunkel.thema !== 'dark') add({ k: 'thema', hard: true, text: 'Die Seite stellt data-theme beim Laden selbst auf „' + dunkel.thema + '“. Den Wert am html-Element nur lesen, erst der eigene Umschalter ändert ihn' });
    else if (dunkel.f === hell.f) add({ k: 'thema', hard: true, text: 'Die dunkle Fassung sieht genauso aus wie die helle' });
    (await js(audit, false)).filter(i => i.k === 'kontrast').forEach(i => add(Object.assign(i, { text: 'Dunkel: ' + i.text }))); await shot('dark', 'Desktop dunkel', 1280, 800);
    await open(360, 740, true, false); (await js(audit, true)).filter(i => i.k === 'breit').forEach(add);
    await open(1280, 800, false, false, null); const r = await js(clicker, LEEREN.source, 30000); checks.klicks = r.n; if (r.formular) checks.formular = r.formular;
    if (r.dead.length) add({ k: 'tot', hard: r.dead.length > 2, text: r.dead.length + ' Bedienelemente tun beim Klick nichts: ' + r.dead.slice(0, 8).map(x => '„' + x + '“').join(', ') });
    const dlg = await js('()=>window.__dlg||[]'); if (dlg.length) add({ k: 'dialog', text: 'Benutzt Browser-Dialoge (' + [...new Set(dlg)].join(', ') + ')' });
    await gespeichert();
  } catch (e) {
    if (signal && signal.aborted) throw { message: 'Abgebrochen.', aborted: true };
    add({ k: 'haengt', hard: true, text: /timeout/.test(e.message) ? 'Seite reagiert nicht mehr (Endlosschleife oder zu schwere Animation)' : 'Prüfung abgebrochen: ' + String(e.message).slice(0, 120) });
  } finally { if (signal) signal.removeEventListener('abort', kill); kill(); }
  if (errs.size) add({ k: 'js', hard: true, text: 'JavaScript-Fehler: ' + [...errs].slice(0, 4).join(' | ') });
  if (blocked.size) add({ k: 'netz', hard: true, text: 'Lädt externe Dateien (gesperrt): ' + [...blocked].slice(0, 3).join(', ') });
  const score = Math.max(0, 100 - issues.reduce((s, i) => s + (WEIGHT[i.k] || (i.hard ? WEIGHT.hard : WEIGHT.soft)), 0));
  return { score, issues, shots, checks };
}
// Höchstens drei Prüffenster gleichzeitig
let laufend = 0; const warten = [];
async function inspect(html, signal, on) {
  if (laufend >= 3) await new Promise(r => warten.push(r)); laufend++;
  try {
    if (signal && signal.aborted) throw { message: 'Abgebrochen.', aborted: true }; // auch wenn der Abbruch beim Warten kam
    return await run(html, signal, on);
  } finally { laufend--; if (warten.length) warten.shift()(); }
}
module.exports = { inspect };
