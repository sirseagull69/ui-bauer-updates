{
window.addEventListener = window.hoertZu; /* siehe vorher.js */
const $ = i => document.getElementById(i), main = $('main'), dialog = $('dialog');
const esc = t => String(t).replace(/[&<>"']/g, z => '&#' + z.charCodeAt(0) + ';');
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
/* Eine Codebasis, zwei Produkte. Welches es ist, steht im html: data-produkt */
const UB = document.documentElement.dataset.produkt === 'valv', LINK = {smedja:'', valv:''};
const OLE = document.documentElement.dataset.ole;
const ANDERER = UB ? OLE : 'Valv';
/* Läuft das hier auf dem PC oder auf dem Server? Danach richten sich Adressen und ein paar Sätze */
const AM_SERVER = document.documentElement.dataset.ort === 'server', ENDE = '.' + document.documentElement.dataset.endung, WEB = document.documentElement.dataset.schema + '://', je = (pc, server) => AM_SERVER ? server : pc;
const REIHE = 'var(--reihe)';
const SCHRITTE = [['Code holen',20],['Bauen',65],['Prüfen',88],['Online stellen',100]];
/* Die Verbindung zur Leitung. S ist immer das, was dort wirklich steht, dazu ein paar Dinge, die nur diese Ansicht betreffen */
const MIN = 60000, STD = 60*MIN, TAG = 24*STD, GB = 1e9;
const FARBE = ['glut','indigo'].map(w => [1,2,3,4,6,5].map(i => '--' + w + 'welt-' + i));
async function rufe(art, weg, inhalt, kopf){
  /* Kommt eine App dazu, reißen kurz Verbindungen ab. Dann nochmal, mit derselben Nummer, damit nichts doppelt passiert */
  const nochmal = art !== 'PUT' || weg.startsWith('/api/hochladen'), headers = {...kopf, ...(art === 'POST' ? {'X-Einmal':[...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('')} : {})}; let r;
  for (let n = 0; !r; n++) try { r = await fetch(weg, {method:art, body:inhalt, headers}); } catch { if (!nochmal || n > 4) throw new Error((UB ? 'Valv' : OLE) + ' antwortet gerade nicht. ' + je('Läuft Docker Desktop noch?', 'Ist der Server an?')); await new Promise(g => setTimeout(g, 200*2**n)); }
  const j = await r.json().catch(() => ({})); if (r.status === 401) location.reload(); if (r.status === 428 && !kopf?.['X-Ja']) return rufe(art, weg, inhalt, {...kopf, 'X-Ja':await nochmalPasswort()}); if (!r.ok) throw new Error(j.fehler || 'Das ging nicht.'); return j;
}
/* Auf dem Server fragt die Tür vor dem Löschen und vor dem Zeigen von Geheimnissen nochmal nach dem Passwort */
function eigenesFenster(html){ const d = document.createElement('dialog'); d.className = 'g-dialog'; d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => d.remove()); d.querySelectorAll('[data-zu]').forEach(k => k.onclick = () => d.close()); d.querySelectorAll('.g-passwort input').forEach(i => Gnista.passwort(i, {ab:10})); d.showModal(); return d; }
function formular(d, tun){ const f = d.querySelector('form'), p = f.querySelector('.fehler'), k = f.querySelector('.glut'); f.onsubmit = async e => { e.preventDefault(); p.hidden = true; k.disabled = true; try { await tun(Object.fromEntries(new FormData(f))); } catch (x){ p.textContent = x.message; p.hidden = false; f.querySelectorAll('.g-passwort input').forEach(i => { i.value = ''; i.dispatchEvent(new Event('input')); }); f.querySelector('.g-passwort input')?.focus(); } k.disabled = false; }; }
/* Passwörter tippt man nur einmal, dafür kann man sie aufdecken. Neue Felder zeigen, ob es lang genug ist */
const PWFELD = (name, text, art) => '<div class="feld"><label for="pw-' + name + '">' + text + '</label><span class="g-passwort"><input id="pw-' + name + '" type="password" name="' + name + '" autocomplete="' + art + '" required' + (art === 'new-password' ? ' aria-describedby="pw-stand"' : '') + '></span>' + (art === 'new-password' ? '<div class="stand" id="pw-stand"></div>' : '') + '</div>', PWENDE = knopf => '<p class="fehler" role="alert" hidden></p><div class="g-reihe" style="gap:10px"><button class="g-knopf glut">' + knopf + '</button><button type="button" class="g-knopf leise" data-zu>Abbrechen</button></div>';
const nochmalPasswort = () => new Promise((gut, schlecht) => { let ja; const d = eigenesFenster('<h2>Bist <b>du es?</b></h2><form class="g-formular"><p class="g-leise">Dafür braucht es noch einmal dein Passwort.</p>' + PWFELD('passwort', 'Dein Passwort', 'current-password') + PWENDE('Weiter') + '</form>'); d.addEventListener('close', () => ja ? gut(ja) : schlecht(new Error('Abgebrochen. Es wurde nichts geändert.'))); formular(d, async w => { ja = (await rufe('POST', '/api/ja', JSON.stringify(w), {'Content-Type':'application/json'})).ja; d.close(); }); });
const post = (weg, w) => rufe('POST', '/api/' + weg, JSON.stringify(w || {}), {'Content-Type':'application/json'});
/* Wer angemeldet ist und das Passwort, für Ole und Valv dasselbe */
async function geraete(){
  const l = $('geraete'), wort = $('geraetewort'); let darf = false; const geht = async tun => { try { await tun(); wort.hidden = true; } catch (e){ wort.textContent = e.message; wort.hidden = false; } };
  const male = G => { if (!l.isConnected) return; $('allezeile').hidden = G.length < 2; l.innerHTML = [...G].sort((a, b) => b.dieses - a.dieses).map(g => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(g.name) + '<small>' + (g.dieses ? 'Dieses Gerät' : 'Zuletzt ' + seit(g.zuletzt)) + (g.ort ? ', ' + esc(g.ort) : '') + '</small></span><button class="g-knopf leise" data-id="' + esc(g.id) + '" aria-label="' + esc(g.name) + ' abmelden">Abmelden</button></div>').join(''); klick(l, 'id', id => geht(async () => { const g = G.find(x => x.id === id), n = await post('geraet-weg', {id}); if (g.dieses) location.reload(); else male(n.geraete); })); };
  $('alleraus').onclick = () => geht(async () => { await post('geraete-weg'); location.reload(); });
  $('pwneu').onclick = () => { const n = eigenesFenster('<h2>Neues <b>Passwort</b></h2><form class="g-formular"><p class="g-leise">Danach sind alle anderen Geräte abgemeldet.</p>' + (darf ? '' : PWFELD('alt', 'Bisheriges Passwort', 'current-password')) + PWFELD('neu', 'Neues Passwort', 'new-password') + PWENDE('Ändern') + '</form>'); formular(n, async w => { await post('passwort', w); n.close(); geraete(); Gnista.meldung('Neues Passwort gilt. Alle anderen Geräte sind abgemeldet.'); }); };
  await geht(async () => { const j = await rufe('GET', '/api/geraete'); darf = j.darf; male(j.geraete); });
}
const tu = async (was, w) => { const j = await rufe('POST', '/api/' + was, JSON.stringify(w || {}), {'Content-Type':'application/json'}); if (j.stand) nimm(j.stand); return j; };
/* Etwas tun und sagen, falls es nicht klappt. Der Knopf wartet so lange */
async function mach(knopf, tun){ const t = knopf && !knopf.children.length ? knopf.textContent : null; if (knopf){ knopf.disabled = true; if (t) knopf.textContent = 'Moment …'; } try { await tun(); } catch (e){ Gnista.meldung(e.message, {ms:9000}); } if (knopf && knopf.isConnected){ knopf.disabled = false; if (t) knopf.textContent = t; } }
const tagVon = h => { const t = Array(24).fill(0), j = Math.floor(Date.now()/STD); for (let k = 0; k < 24; k++) t[new Date((j - k)*STD).getHours()] = h[j - k] || 0; return t; };
function nimm(j){
  if (UB) { S.projekte = j.datenbanken.map(d => ({...d, db:d.verbunden, tag:tagVon(d.stunden)})); S.stufen = j.stufen; S.platten = j.platten; } else { S.projekte = j.projekte.map(p => ({...p, ram:p.ram/GB, tag:tagVon(p.stunden)})); S.staende = j.staende; S.adressen = j.adressen; S.speicher = j.speicher; S.stufen = j.stufen; S.hinten = j.hinten; S.sperre = j.sperre; S.umzug = j.umzug; }
  S.projekte.forEach(p => { const n = p.tag[new Date().getHours()]; p.last = n > 100 ? 5 : n > 30 ? 4 : n > 8 ? 3 : n ? 2 : 1; });
  S.gezaehlt = j.gezaehlt; S.wach = j.wach || []; S.platz = j.platz; S.nas = j.nas; S.fremd = j.fremd || []; S.weg = j.weg || []; S.passiert = j.passiert; S.getan = j.getan; S.bereit = j.bereit; LINK.smedja = j.links.smedja; LINK.valv = j.links.valv;
}
/* Nur neu zeichnen, wenn sich wirklich etwas geändert hat */
const bild = () => JSON.stringify([S.projekte.map(p => [p.id, p.name, p.db, p.app, p.aus, p.mb, p.vars, p.heim, p.sicher, p.tabellen, p.leute, p.wege, p.offen, p.server && [p.server.eigen, p.server.mb, p.server.platte, p.server.voll]]), (S.staende || []).map(s => [s.id, s.stand, s.foto?.breit, s.bild, !!s.wartet]), S.adressen, S.passiert, S.getan, S.bereit, S.nas, S.fremd, S.weg, S.sperre, S.umzug]);
let naechste = 0, zuletzt = Date.now(), netz = null;
/* Antwortet der Server nicht, kommt ein Streifen unter den Kopf, der Inhalt bleibt stehen. Der Baustein spricht vom Internet, hier geht es aber um den eigenen Server */
function netzBinden(){
  const wer = UB ? 'Valv' : OLE; netz = Gnista.verbindung($('netz'), {stand:() => 'Du siehst den Stand von ' + uhr(zuletzt) + ' Uhr. ' + je('Läuft Docker Desktop noch?', 'Ist der Server an und dein Gerät zu Hause im WLAN?'), da:() => 'Alles ist aktuell.', pruefen:() => fetch('/api/stand').then(r => r.ok, () => false)});
  const t = $('netz').querySelector('p span'), um = () => { if (/Internet/.test(t.textContent)) t.textContent = wer + (/^Immer/.test(t.textContent) ? ' antwortet immer noch nicht' : ' antwortet nicht'); }; new MutationObserver(um).observe(t, {childList:true}); um();
}
/* Solange jemand drückt, wird nichts neu gezeichnet: Sonst verschwindet der Knopf unter dem Finger und der Klick geht verloren */
let druck = false, faellig = false;
const los1 = () => setTimeout(() => { druck = false; zeichne(); }, 60);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, x => { if (e === 'pointerdown' || x.key === ' ' || x.key === 'Enter') druck = true; }, true);
for (const e of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(e, los1, true);
function zeichne(){ if (main.gStand?.haelt?.()) return false; if (faellig && !druck && S.auftakt < 0 && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && ort !== 'logs' && (!inTabellen() || !S.db.reiter)){ zeig(true); return true; } return false; }
async function nachsehen(){
  clearTimeout(naechste); const vorher = bild(), alt = new Map((S.staende || []).map(s => [s.id, s.stand, s.foto?.breit, !!s.wartet]));
  if (!document.hidden) try { nimm(await rufe('GET', '/api/stand')); zuletzt = Date.now(); netz?.setzen(true); } catch { netz?.setzen(false); }
  const neu = (S.staende || []).filter(s => alt.get(s.id) === 'laeuft' && s.stand !== 'laeuft');
  if (bild() !== vorher) faellig = true; if (zeichne()); else if (main.gStand) main.gStand();
  for (const s of neu){ if (!pr(s.p) || (ort === 'stand-' + s.id && main.gStand?.haelt?.())) continue; Gnista.meldung(s.stand === 'online' ? '„' + pr(s.p).name + '“ ist online.' : 'Bei „' + pr(s.p).name + '“ ging es nicht.'); if (s.stand === 'online' && ort === 'stand-' + s.id && $('gross')) Gnista.geschafft($('gross'), {weit:70}); }
  clearTimeout(naechste); naechste = setTimeout(nachsehen, (S.staende || []).some(s => s.stand === 'laeuft') ? 700 : S.bereit.da ? 8000 : 2000);
}
/* Unten steht nur, was für alle gilt. Was zu einem Projekt gehört, steht oben auf seiner eigenen Seite */
const EINST = ['einstellungen','Einstellungen','<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>'];
const BEREICHE = UB ? [
  ['datenbanken','Datenbanken','<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.700 3.600 3 8 3s8-1.300 8-3V6M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3"/>'],
  ['sicherungen','Sicherungen','<path d="M12 3l7.500 3v5.500c0 4.500-3 7.700-7.500 9.500-4.500-1.800-7.500-5-7.500-9.500V6z"/><path d="M8.800 12l2.300 2.300 4.200-4.400"/>'],
  EINST] : [
  ['projekte','Projekte','<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'],
  ['adressen','Adressen','<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>'],
  ['logs','Meldungen','<path d="M4 6h16M4 12h11M4 18h14"/>'],
  EINST];
/* Die Reiter auf der Seite eines Projekts oder einer Datenbank */
const REITER = UB ? [['','Tabellen'],['leute','Leute'],['dateien','Dateien'],['einstellungen','Einstellungen']] : [['','Übersicht'],['fassungen','Fassungen'],['einstellungen','Einstellungen']];
const reiterTeil = teil => '<div class="g-reiter haupt" id="haupt" aria-label="Bereiche">' + REITER.map(([k, t]) => '<button aria-selected="' + (k === teil) + '">' + t + '</button>').join('') + '</div>';
const reiterBinden = (p, teil) => { const da = REITER.findIndex(x => x[0] === teil); Gnista.reiter($('haupt'), i => { if (i !== da) location.hash = seite(p.id, REITER[i][0]); }); const an = $('haupt').children[da]; $('haupt').scrollLeft = an.offsetLeft - 60; };
/* Welcher Reiter ist offen? */
const teilJetzt = () => ort.split('/')[1] || '', inTabellen = () => UB && ort.startsWith('d-') && !teilJetzt();
const seite = (id, teil) => (UB ? 'd-' : 'p-') + id + (teil ? '/' + teil : '');
const ICON = p => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
let S, ort = '';

/* Kleine Helfer */
const pr = id => S.projekte.find(p => p.id === id), st = id => S.staende.find(s => s.id === id);
const farbe = p => 'var(' + FARBE[UB ? 1 : 0][S.projekte.indexOf(p) % 6] + ')';
const zahl = (n, k) => Number(n).toLocaleString('de-DE', k === undefined ? {} : {minimumFractionDigits:k, maximumFractionDigits:k});
const uhr = d => new Date(d).toLocaleTimeString('de-DE', {hour:'2-digit', minute:'2-digit'});
const seit = w => { const m = Math.round((Date.now() - w)/MIN); if (m < 1) return 'gerade eben'; if (m < 60) return 'vor ' + m + ' Min.'; const a = new Date(w), h = new Date(), t = Math.round((new Date(h).setHours(0,0,0,0) - new Date(a).setHours(0,0,0,0))/TAG); return t < 1 ? 'heute, ' + uhr(w) : t < 2 ? 'gestern, ' + uhr(w) : 'vor ' + t + ' Tagen'; };
const wannKurz = w => new Date(w).toDateString() === new Date().toDateString() ? uhr(w) : new Date(w).toLocaleDateString('de-DE', {day:'numeric', month:'numeric'});
const sekunden = n => n < 120 ? n + (n === 1 ? ' Sekunde' : ' Sekunden') : Math.round(n/60) + ' Minuten';
const groesse = b => b < 1e6 ? zahl(Math.ceil(b/1000)) + ' KB' : b < 1e9 ? zahl(Math.round(b/1e6)) + ' MB' : zahl(b/1e9, b < 1e11 ? 1 : 0) + ' GB';
const kurz = t => t.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-').slice(0, 40).replace(/^-+|-+$/g,'');
const adressLink = p => '<a class="ziel" target="_blank" rel="noopener" href="' + WEB + esc(adresse(p)) + '/">' + esc(adresse(p)) + '</a>';
const adresse = p => (S.adressen.find(a => a.p === p.id) || {name:p.id + ENDE}).name + S.hinten;
const hin = (h, t) => LINK[h] ? '<a class="g-knopf leise" target="_blank" rel="noopener" href="' + LINK[h] + '">' + t + '</a>' : '';
const marke = s => ({online:'<span class="g-marke gut">Online</span>', laeuft:'<span class="g-marke offen">Wird gebaut</span>', fehler:'<span class="g-marke gefahr">Ging nicht</span>', frueher:'<span class="g-marke">Früher</span>'})[s];
/* Eine angehaltene App hat zwar eine Fassung online, aber gerade läuft sie nicht */
const markeVon = s => s.stand === 'online' && pr(s.p)?.aus ? '<span class="g-marke">Angehalten</span>' : s.wartet ? '<span class="g-marke offen">Wartet</span>' : marke(s.stand);
const inMB = n => n < 1024 ? n + ' MB' : zahl(n/1024, n % 1024 ? 1 : 0) + ' GB';
const vom = p => S.staende.filter(s => s.p === p.id).sort((a, b) => b.wann - a.wann);
const zustand = p => { const l = vom(p); return !l.length ? 'leer' : l.some(s => s.stand === 'laeuft') ? 'laeuft' : l.some(s => s.stand === 'online') ? p.aus ? 'aus' : 'online' : 'fehler'; };
/* Was im Fenster einer App zu sehen ist: das Bild, das Ole nach dem Bauen gemacht hat. Gibt es noch keins, eine ruhige Fläche mit dem Namen */
const ansicht = (p, s, breit) => '<div class="seite' + (breit ? ' breit' : '') + '" aria-hidden="true">' + (s?.foto ? '<img class="echt" src="' + esc(breit ? s.foto.breit : s.foto.schmal) + '" alt="" decoding="async" draggable="false">' : '<div class="s-neu"><h4>' + esc(p.name) + '</h4><p>' + (!s ? 'Noch leer' : s.stand === 'laeuft' ? 'Hier entsteht etwas Neues.' : s.bild?.bald ? 'Das Bild kommt gleich.' : esc(s.text)) + '</p></div>') + '</div>';
const laufend = p => { const l = vom(p); return l.find(s => s.stand === 'online') || l[0]; };
/* Kleines Bild eines Projekts, sonst sein Anfangsbuchstabe */
const mini = (p, s) => { const f = !UB && p && (s ? s.foto : laufend(p)?.foto); return f ? '<img class="mini" src="' + esc(f.schmal) + '" alt="" width="44" height="44" decoding="async">' : '<span class="mini wort" aria-hidden="true">' + (p ? esc([...p.name][0].toUpperCase()) : '<i></i>') + '</span>'; };
/* Bei ein oder zwei Apps ist am Computer Platz für breite Fenster */
const wenige = () => S.projekte.length < 3 && innerWidth > 760;
const pillen = (l, wert, name) => l.map(([w, t]) => '<button class="g-pille" data-' + name + '="' + esc(w) + '" aria-pressed="' + (w === wert) + '">' + esc(t) + '</button>').join('');
/* Eine Zeile, die ihren Wert zeigt und sich zum Ändern aufklappt */
const wertzeile = (titel, klein, wert, innen) => '<details class="g-wert" name="werte"><summary><span>' + titel + (klein ? '<small>' + klein + '</small>' : '') + '</span><b>' + wert + '</b></summary><div class="g-reihe" role="group" aria-label="' + titel + '">' + innen + '</div></details>';
const zurueck = (h, t) => '<a class="zurueck" href="#' + h + '">' + ICON('<path d="M14 6l-6 6 6 6"/>') + esc(t) + '</a>';
const fassungen = l => '<ol class="fassungen">' + l.map(s => fassung(s, true)).join('') + '</ol>';
const fassung = (s, ohne) => { const p = pr(s.p); return '<li><a href="#stand-' + s.id + '"><span class="blick">' + ansicht(p, s) + '</span><span>' + esc(ohne ? s.text : p.name) + (ohne ? '' : '<small>' + esc(s.text) + '</small>') + '</span>' + markeVon(s) + '<time>' + seit(s.wann) + '</time></a></li>'; };
const klick = (wo, name, tun) => wo.querySelectorAll('[data-' + name + ']').forEach(b => b.onclick = () => tun(b.dataset[name], b));

/* Die Bühne: Licht von unten, davor das Echte. Ole: die Apps stehen als Fenster im Licht, je höher, desto mehr Besuch. Valv: ein Gewölbe, ein Fach je Datenbank.
   Das Licht ist ein stehender Verlauf in CSS. Nichts malt dauernd, deshalb bleibt es am Handy flüssig.
   o: art gross (Start), klein (Arbeitsseiten) oder form (ein Ding groß), titel, unter, tun (Knöpfe), zurueck, mehr, schau (das Bild), bau (wächst gerade) */
let szene = '', szeneOrt = '';
const aufLicht = t => t.replaceAll('"g-knopf glut"', '"g-knopf weiss"').replaceAll('"g-knopf hell"', '"g-knopf glas"');
function buehne(o){
  $('buehne').className = (o.art || 'klein') + (o.bau ? ' bau' : '') + (o.schau ? '' : ' leer');
  $('ansage').innerHTML = (o.zurueck || '') + '<h1>' + o.titel + '</h1>' + (o.unter === undefined ? '' : '<p id="unter">' + o.unter + '</p>') + (o.mehr || '') + (o.tun ? '<div class="g-reihe">' + aufLicht(o.tun) + '</div>' : '');
  /* Dasselbe Bild bleibt stehen. Ändert es sich auf derselben Seite, kommt es ohne Auftritt und dort, wohin man geschoben hat */
  const s = o.schau || ''; if (s === szene) return; const da = szene && szeneOrt === ort, alt = $('schau').querySelector('.reihe')?.scrollLeft; szene = s; szeneOrt = ort; $('schau').innerHTML = s; $('schau').className = da ? 'steht' : '';
  const r = $('schau').querySelector('.reihe'), m = r?.querySelector('.mitte'); if (r) r.scrollLeft = da && alt !== undefined ? alt : m ? m.offsetLeft - (r.clientWidth - m.offsetWidth)/2 : 0;
}
/* Das Größte in die Mitte, der Rest abwechselnd daneben */
const turm = (l, wert) => { const r = []; [...l].sort((a, b) => wert(b) - wert(a)).forEach((x, i) => i % 2 ? r.unshift(x) : r.push(x)); return r; };
const oben = wert => [...S.projekte].sort((a, b) => wert(b) - wert(a))[0];
/* Oben im Fenster steht, wie viel los war, oder was gerade anders ist */
const aufFenster = p => { const z = zustand(p); return (S.umzug?.apps || []).some(a => a.id === p.id && a.stand === 'wartet') ? 'Muss neu gebaut werden' : z === 'leer' ? 'Noch leer' : z === 'aus' ? 'Angehalten' : z === 'laeuft' ? vom(p).find(s => s.stand === 'laeuft').wartet ? 'Gleich dran' : 'Wird gebaut' : z === 'fehler' ? 'Ging nicht' : wenige() ? stueck(summe(p), 'Aufruf', 'Aufrufe') : zahl(summe(p)); };
const fensterName = p => p.name + ', ' + (zustand(p) === 'online' ? stueck(summe(p), 'Aufruf', 'Aufrufe') + ' in 24 Stunden' : aufFenster(p));
const hoehe = p => { const max = Math.max(...S.projekte.map(summe)); return (S.projekte.length < 2 ? 1 : max ? .56 + .44*Math.sqrt(summe(p)/max) : .8).toFixed(3); };
const skyline = () => { const breit = wenige(), vorn = oben(summe); return '<div class="reihe' + (breit ? ' wenig' : '') + '">' + turm(S.projekte, summe).map((p, i) => '<a class="fenster' + (p === vorn ? ' mitte' : '') + (p.aus ? ' aus' : '') + '" data-id="' + p.id + '" href="#p-' + p.id + '" style="--h:' + hoehe(p) + ';--i:' + i + '" aria-label="' + esc(fensterName(p)) + '"><span class="leiste"><b>' + esc(p.name) + '</b><i>' + aufFenster(p) + '</i></span>' + ansicht(p, laufend(p), breit) + '</a>').join('') + '</div>'; };
/* Neue Zahlen kommen in die Fenster, ohne dass etwas neu aufgebaut wird */
const fensterLive = () => $('schau').querySelectorAll('.fenster').forEach(e => { const p = pr(e.dataset.id); if (!p) return; const i = e.querySelector('.leiste i'), t = aufFenster(p); if (i.textContent !== t){ i.textContent = t; e.setAttribute('aria-label', fensterName(p)); } if (e.style.getPropertyValue('--h') !== hoehe(p)) e.style.setProperty('--h', hoehe(p)); });
/* Ein Fach im Gewölbe. Auf den Zetteln stehen die ersten drei Tabellen */
const fach = (p, zettel) => '<i class="leeres">' + (zettel ? p.tabellen.slice(0, 3).map((t, i) => '<em style="--k:' + i + '">' + esc(t.name) + '</em>').join('') : '') + '</i>';
const fachWort = p => p.server.voll ? 'Voll' : !p.sicher.length ? 'Noch nicht gesichert' : stueck(zeilen(p), 'Eintrag', 'Einträge');
const gewoelbe = () => { const vorn = oben(zeilen); return '<div class="reihe boegen' + (wenige() ? ' wenig' : '') + '">' + turm(S.projekte, zeilen).map((p, i) => '<a class="fach' + (p === vorn ? ' mitte' : '') + '" data-id="' + p.id + '" href="#d-' + p.id + '" style="--i:' + i + '">' + fach(p, true) + '<span><b>' + esc(p.name) + '</b><small>' + fachWort(p) + '</small></span></a>').join('') + '</div>'; };
/* Die App groß: am Computer breit, dazu dieselbe Seite am Handy */
const schaufenster = (p, innen, handy) => '<div class="geraete" id="gross"><div class="rechner' + (p.aus ? ' aus' : '') + '"><span class="leiste"><i></i><i></i><i></i><b>' + esc(adresse(p)) + '</b></span>' + innen + '</div>' + (handy ? '<div class="handy' + (p.aus ? ' aus' : '') + '">' + handy + '</div>' : '') + '</div>';
/* Große Zahlen frei auf der Seite: [Zahl, Einheit, Satz]. Neue Werte kommen hinein, ohne neu zu zeichnen */
const zahlen = l => '<div class="zahlen" id="zahlen">' + l.map(([b, i, t]) => '<div><b>' + b + '</b><i>' + i + '</i><span>' + t + '</span></div>').join('') + '</div>';
const zahlenLive = l => l.forEach(([...w], i) => { const e = $('zahlen')?.children[i]; if (e) w.forEach((t, k) => { if (e.children[k].textContent !== String(t)) e.children[k].textContent = t; }); });
const verlauf = l => l.length ? '<ol class="verlauf">' + l.map(([w, p, t, s, h, f]) => '<li><time>' + esc(w) + '</time>' + mini(pr(p), f) + '<span>' + (h ? '<a href="#' + h + '">' + esc(t) + '</a>' : esc(t)) + '<small>' + esc(s) + '</small></span></li>').join('') + '</ol>' : '<p class="g-leise">Noch nichts.</p>';
/* Wer braucht wie viel: [Projekt, Menge] und was noch frei ist */
const platz = (l, frei) => '<div class="platz" aria-hidden="true">' + l.filter(x => x[1] > 0).map(([p, n]) => '<i style="background:' + farbe(p) + ';flex:' + n + ' 1 0"></i>').join('') + '<i class="frei" style="flex:' + Math.max(1, frei) + ' 1 0"></i></div><p class="g-legende">' + l.map(([p, n]) => '<span><i class="kreis" style="background:' + farbe(p) + '"></i>' + esc(p.name) + ' ' + (n ? groesse(n) : p.aus ? 'angehalten' : 'noch nichts') + '</span>').join('') + '<span>Frei ' + groesse(frei) + '</span></p>';
const platzLive = (l, frei) => { const e = $('band'), t = platz(l, frei); if (e && e.gAlt !== t) e.innerHTML = e.gAlt = t; };

/* Das Dashboard der Startseite. Jede Zahl ist gemessen, was es noch nicht gibt, steht ehrlich da */
const TAGE = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const summe = p => p.tag.reduce((a, b) => a + b, 0), STUNDEN = () => { const s = new Date().getHours(); return Array.from({length:24}, (_, i) => (s - 23 + i + 24) % 24); };
const kennzahl = (id, titel, n, einheit, satz, unten, b = 'w3') => '<section class="g-kachel g-kennzahl ' + b + '" id="' + id + '"><h2>' + titel + '</h2><p class="gross"><span>' + n + '</span>' + (einheit ? ' <small>' + einheit + '</small>' : '') + '</p><p>' + satz + '</p>' + (unten || '') + '</section>';
const setzKenn = (id, n, satz) => { const e = $(id); if (e){ e.querySelector('.gross span').textContent = n; e.querySelector('p:not(.gross)').textContent = satz; } };
/* Aufrufe der letzten sieben Tage, eine Zeile je Wochentag, der heutige unten. Stufen im Verhältnis zur vollsten Stunde */
function woche(){
  const j = Math.floor(Date.now()/STD), w = Array.from({length:7}, () => Array(24).fill(0)), heute = new Date().setHours(12,0,0,0), namen = Array.from({length:7}, (_, i) => TAGE[new Date(heute - (6 - i)*TAG).getDay()]); let max = 0;
  for (const p of S.projekte) for (const k in p.stunden){ const d = new Date(k*STD), i = 6 - Math.round((heute - new Date(d).setHours(12,0,0,0))/TAG); if (j - k < 192 && i >= 0 && i < 7) max = Math.max(max, w[i][d.getHours()] += p.stunden[k]); }
  return {w:w.map(r => r.map(n => max ? n/max : 0)), namen, max};
}
/* Die drei mit dem meisten Verkehr bekommen eine Linie, mehr kann man nicht auseinanderhalten */
const LINIEN = ['var(--glutwelt-1)','var(--daten-2)','var(--daten-3)'], vorn3 = () => [...S.projekte].sort((a, b) => summe(b) - summe(a)).filter(summe).slice(0, 3);
/* Kurven kommen erst, wenn es etwas zu zeigen gibt. Vorher bleibt ihr Platz nicht leer stehen */
const hatKurve = () => { const l = vorn3(); return l.length > 0 && !jung(l); }, hatWoche = () => woche().max > 0;
const graphTeil = (titel, b) => { const l = vorn3(); return !hatKurve() ? '' : '<section class="g-kachel ' + b + '"><h2>' + titel + '</h2>' + (l.length > 1 ? '<p class="g-legende" id="gleg">' + l.map((p, i) => '<span><i style="background:' + LINIEN[i] + '"></i>' + esc(p.name) + '</span>').join('') + '</p>' : '') + '<div id="graph"></div></section>'; };
/* Stunden, in denen niemand gezählt hat, sind null und bleiben im Graphen leer */
const reihe24 = p => { const j = Math.floor(Date.now()/STD); return STUNDEN().map((x, i) => p.tag[x] || (S.wach.includes(j - 23 + i) ? 0 : null)); };
/* Eine Kurve braucht ein paar gemessene Stunden, vorher wäre sie nur ein Strich */
const jung = l => STUNDEN().filter((x, i) => l.some(p => reihe24(p)[i] !== null)).length < 3;
function dashBinden(wort){
  const h = STUNDEN(), l = vorn3(), wer = l.map(p => p.id).join(), W = woche(); let g = null, alt = ''; const da = [hatKurve(), hatWoche()].join();
  if ($('graph')) g = Gnista.graph($('graph'), {name:wort, hoehe:200, zeiten:h.map(x => String(x).padStart(2, '0') + ':00'), reihen:l.map((p, i) => ({name:l.length > 1 ? p.name : wort, farbe:l.length > 1 ? LINIEN[i] : REIHE, werte:reihe24(p)}))});
  const raster = () => { const n = woche(), k = JSON.stringify(n); if (k === alt) return; alt = k; if (n.max) Gnista.wann($('wann'), n.w, {tage:n.namen}); };
  if ($('wann')) raster();
  let ganz = S.projekte.reduce((a, p) => a + summe(p), 0);
  /* Zahlen laufen weiter, ohne dass die Seite neu gezeichnet wird. Kommt jemand Neues in den Graphen, wird sie es doch */
  return () => { const n = S.projekte.reduce((a, p) => a + summe(p), 0); if ([hatKurve(), hatWoche()].join() !== da || vorn3().map(p => p.id).sort().join() !== wer.split(',').sort().join()){ faellig = true; return zeichne(); } if (n === ganz) return; ganz = n; const h = STUNDEN(); if (g) g.werte(h.map(x => String(x).padStart(2, '0') + ':00'), l.map(p => reihe24(pr(p.id)))); if ($('wann')) raster(); };
}
const wannTeil = b => !hatWoche() ? '' : '<section class="g-kachel ' + b + '"><h2>Wann ist viel los?</h2><p class="g-leise klein">' + (Date.now() - S.gezaehlt < 6*TAG ? 'Gezählt seit ' + new Date(S.gezaehlt).toLocaleDateString('de-DE', {weekday:'long', day:'numeric', month:'long'}) : 'Die letzten sieben Tage') + '</p><div id="wann"></div></section>';
const miniVon = p => Gnista.mini($('kruf').querySelector('.g-mini'), STUNDEN().map(x => p.tag[x]), REIHE);

/* Kurze Einführung beim ersten Öffnen. Sie nutzt dieselbe Bühne, der Rest der Seite wartet so lange. S.auftakt: Seite 0 bis 2, sonst -1 */
const GESEHEN = 'gnista-' + (UB ? 'valv' : 'smedja') + '-gesehen';
const gesehen = () => { try { return localStorage.getItem(GESEHEN) === '1'; } catch (e){ return false; } }, merken = () => { try { localStorage.setItem(GESEHEN, '1'); } catch (e){} };
const PAAR = [[OLE,'Was Besucher sehen','Die App selbst, ihre Adresse und alle alten Fassungen.'],['Valv','Was gespeichert wird','Termine, Leute mit ihrem Login und Fotos.']];
const AUFTAKT = UB ? [
  ['Valv <b>merkt sich alles.</b>', 'Stell dir vor, du baust eine App für Fahrradtermine. Hier liegen die Termine, die Leute und ihre Fotos.'],
  ['So <b>geht es.</b>', '', [['1','Datenbank anlegen','Ein Ort für alles, was deine App sich merkt.'],['2','Etwas eintragen','Von Hand. Später macht das deine App.'],['3','Sicher schlafen','Valv legt jede Nacht eine Kopie an.']]],
  ['Valv und <b>' + OLE + '.</b>', 'Zwei Teile, die zusammengehören.', [PAAR[1], PAAR[0]]]] : [
  [OLE + ' bringt <b>dich online.</b>', 'Stell dir vor, du baust eine App für Fahrradtermine. Hier wird daraus eine Seite, die man im Browser öffnet. ' + je('Erst mal nur auf deinem PC.', 'Nur in deinem Heimnetz.')],
  ['So <b>geht es.</b>', '', [['1','App hochladen',OLE + ' baut sie und stellt sie online.'],['2','Adresse geben','Zum Beispiel fahrrad' + ENDE + je(', erst mal nur auf diesem PC.', ', nur in deinem Heimnetz.')],['3','Ruhig ausprobieren','Geht etwas kaputt, holst du die alte Fassung zurück.']]],
  [OLE + ' und <b>Valv.</b>', 'Eine Website ohne Login braucht nur ' + OLE + '.', PAAR]];
function auftakt(){
  const i = S.auftakt, [titel, unter, l] = AUFTAKT[i], letzte = i === AUFTAKT.length - 1; document.body.classList.add('auftakt'); main.innerHTML = '';
  buehne({art:'gross' + (l ? ' liste' : ''), titel, unter:unter || undefined, schau:!S.projekte.length ? '' : UB ? gewoelbe() : skyline(), mehr:l ? '<ol class="erklaert' + (l.length === 2 ? ' zwei' : '') + '">' + l.map(([a, b, c]) => '<li><i>' + a + '</i><span><b>' + b + '</b>' + c + '</span></li>').join('') + '</ol>' : '',
    tun:'<button class="g-knopf glut" id="weiter">' + (letzte ? UB ? 'Erste Datenbank anlegen' : 'Erste App online bringen' : 'Weiter') + '</button><button class="g-knopf hell" id="lassen">' + (letzte ? 'Erst mal umschauen' : 'Überspringen') + '</button><span class="punkte" role="img" aria-label="Seite ' + (i + 1) + ' von ' + AUFTAKT.length + '">' + AUFTAKT.map((_, k) => '<i' + (k === i ? ' class="an"' : '') + '></i>').join('') + '</span>'});
  const zu = tun => { merken(); S.auftakt = -1; danach = tun; ort = '-'; if (tun && location.hash.slice(1) !== BEREICHE[0][0]) location.hash = BEREICHE[0][0]; else zeig(); };
  $('weiter').onclick = () => { if (letzte) return zu(UB ? neueDatenbank : neuesProjekt); S.auftakt++; zeig(); einblenden(); const h = $('ansage').querySelector('h1'); h.tabIndex = -1; h.focus({preventScroll:true}); };
  $('lassen').onclick = () => zu(null);
}
/* Geht ein Fenster genau dann zu, wenn die Einblendung startet, hält Chrome den Block sonst dauerhaft für gesperrt und kein Knopf darin geht mehr. Ein frisches Element kennt die Sperre nicht */
const frisch = () => { const a = $('ansage'), n = a.cloneNode(false); n.append(...a.childNodes); a.replaceWith(n); return n; };
const einblenden = () => { if (!ruhig.matches) frisch().animate([{opacity:0, transform:'translateY(24px)'},{opacity:1, transform:'none'}], {duration:600, easing:'cubic-bezier(.2,.85,.25,1)'}); };
/* danach läuft einmal, sobald die nächste Seite steht */
let danach = null; const geh = (h, tun) => { danach = tun || null; if (location.hash.slice(1) === h) zeig(); else location.hash = h; };
/* Erste Schritte auf der Startseite. Sie haken sich ab, wenn man es wirklich getan hat */
const zumKnoten = () => { const k = $('knoten'); if (!k) return; k.scrollIntoView({block:'center', behavior:ruhig.matches ? 'auto' : 'smooth'}); k.focus({preventScroll:true}); };
const ohne = () => [...S.projekte].reverse().find(p => !p.db);
const ERSTE = UB ? [
  ['anlegen','Datenbank anlegen','Der Ort, an dem deine App alles ablegt.','Loslegen', () => neueDatenbank()],
  ['fuellen','Etwas eintragen','Zum Beispiel einen Termin. Später macht das deine App von selbst.','Eintragen', () => { if (!S.projekte.length) return neueDatenbank(); S.db.reiter = 0; geh(seite((pr(S.db.p) || S.projekte[0]).id), () => $('erst').click()); }],
  ['verbinden','Mit ' + OLE + ' verbinden','Dann darf deine App hier lesen und schreiben.','Verbinden', () => { const p = ohne() || S.projekte[0]; p ? geh(seite(p.id, 'einstellungen'), zumKnoten) : neueDatenbank(); }]] : [
  ['anlegen','App online bringen','Wähl den Ordner aus, den Rest macht ' + OLE + '.','Loslegen', () => neuesProjekt()],
  ['adresse','Adresse geben','Eine zweite, die du dir gut merken kannst, zum Beispiel fahrrad' + ENDE,'Adresse verbinden', () => geh('adressen', () => S.projekte.length ? neueAdresse() : neuesProjekt())],
  ['verbinden','Daten speichern','Nur wenn sich deine App etwas merken soll. Das übernimmt Valv.','Mit Valv verbinden', () => { const p = ohne() || S.projekte[0]; p ? geh('p-' + p.id, zumKnoten) : neuesProjekt(); }]];
const erste = () => { if (S.getan.weg) return ''; const dran = ERSTE.findIndex(x => !S.getan[x[0]]); return '<section class="erste"><header><h2>' + (dran < 0 ? 'Alles <b>geschafft.</b>' : 'Deine <b>ersten Schritte</b>') + '</h2><button class="g-knopf leise" id="erstweg">Ausblenden</button></header><ol>' + ERSTE.map(([k, t, s, b], i) => '<li class="' + (S.getan[k] ? 'fertig' : i === dran ? 'dran' : '') + '"' + (i === dran ? ' aria-current="step"' : '') + '><i>' + (S.getan[k] ? ICON('<path d="M4.500 12.500l5 5L19.500 7"/>') : i + 1) + '</i><h3>' + t + (S.getan[k] ? '<span class="nur-ton">, erledigt</span>' : '') + '</h3><p>' + s + '</p>' + (i === dran ? '<button class="g-knopf weiss" data-erst="' + i + '">' + b + '</button>' : S.getan[k] ? '' : '<button class="g-knopf leise" data-erst="' + i + '">' + b + '</button>') + '</li>').join('') + '</ol></section>'; };
/* Gibt es schon etwas, stehen die offenen Schritte ganz unten */
const ersteUnten = () => ERSTE.some(x => !S.getan[x[0]]) ? erste() : '';
const ersteBinden = () => { klick(main, 'erst', i => ERSTE[i][4]()); if ($('erstweg')) $('erstweg').onclick = () => { S.getan.weg = true; tu('getan', {k:'weg', wert:true}).catch(() => {}); zeig(); Gnista.meldung('Ausgeblendet. Unter „Einstellungen“ holst du sie mit „Kurz erklärt“ zurück.', {zurueck:() => { S.getan.weg = false; tu('getan', {k:'weg', wert:false}).catch(() => {}); zeig(); }}); }; };

/* Projekte */
function projekte(){
  const n = S.projekte.length, fest = S.projekte.filter(p => S.staende.some(s => s.p === p.id && s.stand === 'online')), ruht = fest.filter(p => p.aus), da = fest.length - ruht.length, bau = S.staende.filter(s => s.stand === 'laeuft').sort((a, b) => !!a.wartet - !!b.wartet || a.wann - b.wann), neubau = new Set((S.umzug?.apps || []).filter(a => a.stand === 'wartet').map(a => a.id)), kaputt = S.projekte.filter(p => !neubau.has(p.id)).map(p => vom(p)[0]).filter(s => s && s.stand === 'fehler');
  const satz = bau.length ? 'Es wird <b>gebaut.</b>' : !n ? 'Noch ist <b>Platz.</b>' : da ? kaputt.length && da + ruht.length < n ? 'Fast alles <b>läuft.</b>' : 'Alles <b>läuft.</b>' : ruht.length ? 'Gerade <b>still.</b>' : 'Noch nichts <b>online.</b>', online = (da === 1 ? 'Ein Projekt ist online.' : (da || 'Keine') + ' Projekte sind online.') + (ruht.length ? ruht.length === 1 ? ' „' + esc(ruht[0].name) + '“ ist angehalten.' : ' ' + ruht.length + ' sind angehalten.' : '');
  const unter = bau.length ? '„' + esc(pr(bau[0].p).name) + '“ bekommt gerade eine neue Fassung.' + (bau.length > 1 ? bau.length === 2 ? ' Eine weitere wartet, bis sie dran ist.' : ' ' + (bau.length - 1) + ' weitere warten, bis sie dran sind.' : '') + (da ? ' Alles andere läuft weiter.' : '') : !n ? 'Bring deine erste App online. Sie läuft dann auf deinem ' + je('PC, und nur du kannst sie öffnen.', 'Server und ist nur in deinem Heimnetz zu sehen.') : kaputt.length ? online + ' Bei „' + esc(pr(kaputt[0].p).name) + '“ ging der letzte Versuch nicht' + (S.staende.some(s => s.p === kaputt[0].p && s.stand === 'online') ? ', die Fassung davor läuft weiter.' : '.') : online;
  const hoch = n > 1 && !bau.length && !kaputt.length && !ruht.length && new Set(S.projekte.map(summe)).size > 1 ? ' Je höher das Fenster, desto mehr war in den letzten 24 Stunden los.' : '';
  buehne({art:'gross', titel:satz, unter:unter + hoch, schau:n ? skyline() : '', tun:'<button class="g-knopf glut" id="neu">App online bringen</button>' + (bau.length ? '<a class="g-knopf hell" href="#stand-' + bau[0].id + '">Zuschauen</a>' : kaputt.length ? '<a class="g-knopf hell" href="#stand-' + kaputt[0].id + '">Fehler ansehen</a>' : '')});
  const neue = S.staende.filter(s => Date.now() - s.wann < 7*TAG && ['online','frueher'].includes(s.stand)).length, ram = () => [S.projekte.map(p => [p, p.ram*GB]), S.speicher.frei];
  const werte = () => { const r = S.projekte.reduce((a, p) => a + summe(p), 0); return [[zahl(r), '', r === 1 ? 'Aufruf in 24 Stunden' : 'Aufrufe in 24 Stunden'], S.speicher.ganz ? [zahl(S.speicher.frei/GB, 1), 'GB', 'Arbeitsspeicher frei'] : ['…', '', 'Arbeitsspeicher, wird gleich gemessen'], [zahl(neue), '', neue === 1 ? 'neue Fassung in sieben Tagen' : 'neue Fassungen in sieben Tagen']]; };
  main.innerHTML = (S.sperre ? '<p class="g-hinweis wichtig">' + esc(S.sperre) + '</p>' : '') + (umzugOffen() ? umzugTeil() : '') + (n ? '' : erste()) + (n ? zahlen(werte()) + '<div class="paar"><section><h2>Zuletzt <b>passiert</b></h2>' + verlauf([...S.staende].sort((a, b) => b.wann - a.wann).slice(0, 5).map(s => [wannKurz(s.wann), s.p, pr(s.p).name, s.text + (s.stand === 'fehler' ? ', ging nicht' : ''), 'stand-' + s.id, s])) + '</section><section><h2>Wer braucht <b>wie viel?</b></h2><div id="band"></div><p class="g-leise">Arbeitsspeicher auf deinem ' + je('PC', 'Server') + '.</p></section></div>' + (hatKurve() || hatWoche() ? '<div class="g-dash">' + graphTeil('Aufrufe, letzte 24 Stunden', hatWoche() ? 'w7' : 'w12') + wannTeil(hatKurve() ? 'w5' : 'w12') + '</div>' : '') : '') + (umzugOffen() ? '' : umzugTeil()) + (n ? ersteUnten() : '');
  umzugBinden(); ersteBinden(); $('neu').onclick = neuesProjekt; if (!n) return;
  platzLive(...ram()); const live = dashBinden('Aufrufe'); main.gStand = () => { zahlenLive(werte()); fensterLive(); platzLive(...ram()); live(); };
}

/* Nach dem Umzug auf den Server: Ist alles da, was muss neu gebaut werden, und stehen noch alte Adressen in den Daten? */
const stueck = (n, eins, viele) => zahl(n) + ' ' + (n === 1 ? eins : viele);
/* Oben steht der Umzug nur, solange noch etwas zu tun ist */
const umzugOffen = () => { const u = S.umzug; return !!u && (u.apps.length > 0 || u.dbs.some(d => d.fehlt || d.anders?.length || (u.von !== 'pc' && !d.wann))); };
function umzugTeil(){
  const u = S.umzug; if (!u) return ''; const pc = u.von === 'pc', falsch = u.dbs.filter(d => d.anders?.length || (!pc && !d.fehlt && !d.wann)), offen = u.dbs.filter(d => d.fehlt), baut = u.apps.filter(a => a.stand === 'laeuft').length, wartet = u.apps.length - baut;
  const zeile = (t, s, k) => '<div class="g-zeile"><span>' + t + '<small style="overflow-wrap:anywhere">' + s + '</small></span>' + (k || '') + '</div>', gut = t => '<span class="g-marke gut">' + t + '</span>';
  const drin = d => esc(d.name) + ': ' + stueck(d.tabellen, 'Tabelle', 'Tabellen') + ', ' + stueck(d.zeilen, 'Zeile', 'Zeilen') + ', ' + stueck(d.leute, 'Login', 'Logins') + ', ' + stueck(d.dateien, 'Datei', 'Dateien') + (d.anders?.length ? '. Nicht gleich: ' + esc(d.anders.slice(0, 5).join(', ')) : !pc && !d.fehlt ? d.wann ? ', gesichert ' + seit(d.wann).replace(/\.$/, '') : '. Dafür lag keine Sicherung da' : '');
  return '<section class="g-karte" id="umzug" style="margin-bottom:14px"><h2>' + (pc ? 'Umgezogen <b>vom PC</b>' : 'Zurückgeholt <b>aus der Sicherung</b>') + '</h2>'
    + (u.dbs.length ? zeile('Deine Daten', offen.length ? (S.bereit.da ? 'Kam nicht zurück: ' : 'Kommt gerade an: ') + esc(offen.map(d => d.name).join(', ')) + (S.bereit.da ? '. Starte server/start.sh nochmal. Hilft das nicht, schick Claude diese Meldung.' : '') : u.dbs.map(drin).join('<br>'), offen.length ? S.bereit.da ? '<span class="g-marke gefahr">Fehlt</span>' : '<span class="g-marke">Moment</span>' : falsch.length ? '<span class="g-marke gefahr">Nicht gleich</span>' : gut(pc ? 'Alles gleich' : 'Wieder da')) : '')
    + zeile('Deine Apps', u.apps.length ? (wartet ? stueck(wartet, 'App muss', 'Apps müssen') + ' einmal neu gebaut werden, damit ' + (wartet === 1 ? 'sie' : 'alle') + ' die neuen Adressen ' + (wartet === 1 ? 'kennt' : 'kennen') + '. ' : '') + (baut ? 'Es wird gebaut, eine nach der anderen.' : '') + (u.apps.some(a => a.stand === 'fehler') ? ' Zuletzt nicht geklappt: ' + esc(u.apps.filter(a => a.stand === 'fehler').map(a => a.name).join(', ')) + '.' : '') : 'Alle sind neu gebaut.', wartet ? '<button class="g-knopf glut" id="ubauen">' + (wartet === 1 ? 'Neu bauen' : 'Alle neu bauen') + '</button>' : baut ? '<span class="g-marke">Wird gebaut</span>' : gut('Fertig'))
    + (pc && u.dbs.length ? zeile('Alte Adressen in den Daten', u.adressen === null ? 'Manche Apps merken sich ganze Adressen, zum Beispiel von Bildern. Die zeigen dann noch auf den PC.' : u.adressen ? stueck(u.adressen, 'Eintrag zeigt', 'Einträge zeigen') + ' noch auf den PC.' : 'Es zeigt nichts mehr auf den PC.', u.adressen === 0 ? gut('Keine') : '<button class="g-knopf leise" id="usuchen">Nachsehen</button>') : '')
    + (u.offen.length ? zeile('Konten', 'Bei ' + esc(u.offen.join(', ')) + ' kann sich jeder im Heimnetz selbst ein Konto anlegen, so wie bisher. Ausschalten geht in Valv unter „Leute“.', hin('valv', 'Valv öffnen')) : '')
    + u.hinweise.map(h => '<div class="g-zeile"><span>' + esc(h) + '</span></div>').join('') + '<button class="g-knopf leise" id="ufertig" style="margin:10px 0 12px"' + (u.apps.length || offen.length ? ' hidden' : '') + '>Ausblenden</button></section>';
}
function umzugBinden(){
  if ($('ubauen')) $('ubauen').onclick = () => mach($('ubauen'), async () => { const r = await tu('umzug-bauen'); Gnista.meldung(r.zahl === 1 ? 'Wird gebaut.' : r.zahl + ' Apps werden gebaut, eine nach der anderen.'); zeig(true); nachsehen(); });
  if ($('ufertig')) $('ufertig').onclick = () => mach($('ufertig'), async () => { await tu('umzug-fertig'); zeig(true); });
  if ($('usuchen')) $('usuchen').onclick = () => mach($('usuchen'), async () => { const {treffer} = await tu('umzug-suchen'); if (!treffer.length){ Gnista.meldung('Es zeigt nichts mehr auf den PC.'); S.umzug.adressen = 0; zeig(true); return; }
    const d = eigenesFenster('<h2>Das zeigt noch <b>auf den PC</b></h2><div class="liste">' + treffer.map(t => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(t.name + ', ' + t.tabelle + ', ' + t.spalte) + '<small>' + stueck(t.zahl, 'Eintrag', 'Einträge') + ', zum Beispiel ' + esc(t.beispiel) + '</small></span></div>').join('') + '</div><p class="g-leise">Mit Ja zeigen sie auf ' + esc(ENDE) + '. Vorher wird gesichert.</p><p class="fehler" role="alert" hidden></p><div class="g-reihe" style="gap:10px;margin-top:18px"><button class="g-knopf glut" data-ja>Ja, ändern</button><button class="g-knopf leise" data-zu>Nichts ändern</button></div>');
    d.querySelector('[data-ja]').onclick = e => { const k = e.currentTarget; k.disabled = true; k.textContent = 'Moment …'; tu('umzug-aendern').then(r => { d.close(); Gnista.meldung(stueck(r.zahl, 'Eintrag', 'Einträge') + ' geändert.' + (r.treffer.length ? ' Ein Teil blieb stehen, sieh nochmal nach.' : '')); zeig(true); }, x => { const p = d.querySelector('.fehler'); p.textContent = x.message; p.hidden = false; k.disabled = false; k.textContent = 'Ja, ändern'; }); }; });
}

/* Der eigene kleine Server eines Projekts: was er gerade braucht und wie viel er höchstens darf. Alles gemessen, alle zehn Sekunden neu */
const LAST = new Map();
const serverTeil = b => '<section class="' + b + '" id="lram"></section><section class="' + b + '" id="lcpu"></section>';
function serverBinden(id, hol){
  const jetzt = () => { const x = hol(pr(id)); return {ram:Math.round(x.ram/1048576), cpu:Math.min(100, Math.round(x.cpu/x.kerne)), max:x.max/1048576, kerne:x.kerne}; }, a = jetzt(), l = LAST.get(id) || LAST.set(id, {ram:[], cpu:[]}).get(id);
  const ramSatz = x => (x.ram < x.max*.75 ? 'Das passt gut, erlaubt sind ' : x.ram < x.max*.92 ? 'Wird langsam eng, erlaubt sind ' : 'Fast voll, erlaubt sind ') + inMB(x.max) + '.', cpuSatz = x => x.cpu < 3 ? 'Hat gerade nichts zu tun.' : x.cpu < 60 ? 'Arbeitet entspannt.' : x.cpu < 85 ? 'Hat gut zu tun.' : 'Arbeitet am Anschlag.';
  const merke = x => { l.ram.push(x.ram); l.cpu.push(x.cpu); for (const k of [l.ram, l.cpu]) if (k.length > 30) k.shift(); }; if (!l.ram.length) merke(a);
  const R = Gnista.auslastung($('lram'), {name:'Arbeitsspeicher', einheit:'MB', max:a.max || 1, werte:l.ram.concat(a.ram), farbe:REIHE, satz:ramSatz(a)}), C = Gnista.auslastung($('lcpu'), {name:'Prozessor', werte:l.cpu.concat(a.cpu), farbe:REIHE, satz:cpuSatz(a)});
  return () => { const x = jetzt(); merke(x); R.neu(x.ram, ramSatz(x)); C.neu(x.cpu, cpuSatz(x)); };
}

/* Ein Projekt */
const bildWort = s => !s.bild ? 'So sieht man sie in ' + OLE + '. Stimmt es nicht mehr, mach ein neues.' : s.bild.bald ? (s.bild.grund ? esc(s.bild.grund) + ' Gleich kommt der nächste Versuch.' : 'Wird gerade gemacht. Beim ersten Mal dauert es ein paar Minuten.') : 'Hat nicht geklappt. ' + esc(s.bild.grund || '') + ' Die App läuft trotzdem.';
function projekt(p, teil){
  const l = vom(p), jetzt = l.find(s => s.stand === 'online'), bau = l.find(s => s.stand === 'laeuft');
  buehne({art:'form', schau:schaufenster(p, ansicht(p, jetzt || l[0], true), ansicht(p, jetzt || l[0])), zurueck:zurueck('projekte', 'Alle Projekte'), titel:'<b>' + esc(p.name) + '</b>', unter:p.aus ? esc(adresse(p)) + '<br>Diese App ist angehalten und braucht keinen Arbeitsspeicher. Ihre Daten bleiben da.' : (jetzt ? adressLink(p) : esc(adresse(p))) , tun:(p.aus ? '<button class="g-knopf glut" id="schalter">App starten</button>' : '') + '<button class="g-knopf ' + (p.aus ? 'hell' : 'glut') + '" id="los"' + (bau ? ' disabled' : '') + '>Neue Fassung online stellen</button>' + (jetzt && !p.aus ? '<a class="g-knopf hell" id="seite" target="_blank" rel="noopener" href="' + WEB + esc(adresse(p)) + '/">Seite öffnen</a>' : '')});
  const adr = S.adressen.filter(a => a.p === p.id), vorn = l.slice(0, 4), TEIL = {
    '':() => '<div class="g-dash">' + kennzahl('kruf', 'Aufrufe', zahl(summe(p)), '', summe(p) ? 'in den letzten 24 Stunden' : 'Noch nichts los', '<div class="g-mini"></div>', jetzt && !p.aus ? 'w3' : 'w12') + (jetzt && !p.aus ? serverTeil('w3') : '')
      + '<section class="g-kachel w7"><h2>Letzte Fassungen</h2>' + (vorn.length ? fassungen(vorn) : '<p class="g-leise">Noch keine.</p>') + (l.length > 4 ? '<a class="g-knopf leise" style="align-self:start;margin-top:12px" href="#' + seite(p.id, 'fassungen') + '">Alle ' + l.length + ' ansehen</a>' : '') + '</section>'
      + '<section class="g-karte w5"><h2>Gehört dazu</h2><div class="g-zeile"><span style="overflow-wrap:anywhere">' + (adr.length > 1 ? 'Adressen' : 'Adresse') + '<small>' + adr.map(a => esc(a.name + S.hinten)).join('<br>') + '</small></span><a class="g-knopf leise" href="#adressen">Ändern</a></div><div class="g-zeile"><span>Meldungen<small>Was die App gerade tut. Klemmt etwas, schau hier zuerst.</small></span><button class="g-knopf leise" id="meld">Ansehen</button></div><div class="g-zeile"><span>' + (p.db ? 'Verbunden mit ' + ANDERER + '<small>Datenbank „' + esc(p.name) + '“</small>' : 'Speichert noch nichts<small>Soll sich deine App etwas merken? ' + ANDERER + ' legt eine Datenbank an und verbindet sie.</small>') + '</span><div class="g-reihe">' + (p.db ? hin('valv', ANDERER + ' öffnen') + '<button class="g-knopf leise" id="knoten">Trennen</button>' : '<button class="g-knopf leise" id="knoten">Mit ' + ANDERER + ' verbinden</button>') + '</div></div></section></div>',
    fassungen:() => '<div class="kopf-reihe"><p class="g-leise">Jede Änderung ist eine neue Fassung. Ging etwas schief, tipp auf eine ältere und hol sie zurück.</p>' + alteKnopf([p]) + '</div>' + fassungen(l) + (p.geloescht ? '<p class="g-leise geloescht">' + (p.geloescht === 1 ? 'Eine Fassung ist gelöscht' : p.geloescht + ' Fassungen sind gelöscht') + ' und noch einen Tag lang da. <button class="textknopf" id="altewieder">Zurückholen</button></p>' : ''),
    einstellungen:() => '<div class="g-dash"><section class="g-karte w7"><h2>Verhalten</h2>'
    + (jetzt ? '<div class="g-zeile"><span>App anhalten<small>Sie ist dann nicht mehr zu öffnen und braucht keinen Arbeitsspeicher. Daten und Fassungen bleiben, und sie bleibt aus, bis du sie startest.</small></span><button class="g-knopf leise" id="schalter2"' + (bau ? ' disabled' : '') + '>' + (p.aus ? 'App starten' : 'App anhalten') + '</button></div>' : '')
    + (jetzt && !p.aus ? '<div class="g-zeile"><span>Bild der App<small>' + bildWort(jetzt) + '</small></span><button class="g-knopf leise" id="bildneu"' + (jetzt.bild?.bald && !jetzt.bild.grund ? ' disabled' : '') + '>Neu machen</button></div>' : '')
    + (p.app ? wertzeile('Arbeitsspeicher', 'So viel darf die App höchstens nehmen.' + (p.ram && !p.aus ? ' Gerade braucht sie ' + groesse(p.ram*GB) + '.' : '') + ' Gib ihr nur mehr, wenn sie von selbst neu startet.', inMB(p.mb), pillen(S.stufen.map(n => [String(n), inMB(n)]), String(p.mb), 'mb')) : '')
    + (AM_SERVER ? '<div class="g-zeile"><span>Geräte im Heimnetz<small>' + (S.sperre ? esc(S.sperre) : p.heim.length ? 'Diese App darf zu: ' + esc(p.heim.join(', ')) : 'Diese App kommt an keins heran, auch nicht an Router oder NAS.') + '</small></span><div class="g-reihe">' + p.heim.map(h => '<button class="g-knopf leise" data-heimweg="' + esc(h) + '">' + esc(h) + ' wieder sperren</button>').join('') + '<button class="g-knopf leise" id="heimneu">Eins erlauben</button></div></div>' : '')
    + '<div class="g-zeile"><span>Von selbst veröffentlichen<small>Sobald im Code etwas Neues liegt. Dafür braucht ' + OLE + ' GitHub.</small></span>' + SPAETER + '</div><div class="g-zeile"><span>Projekt löschen<small>Alle Fassungen verschwinden. Die Datenbank bleibt in ' + ANDERER + '.</small></span><button class="g-knopf" id="weg">Zum Löschen halten</button></div></section><section class="g-karte w5"><h2>Geheimnisse</h2><p class="g-leise">Passwörter und Schlüssel, die deine App braucht, die aber niemand sehen soll.</p>' + p.vars.map(([k, fest], i) => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(k) + (fest ? '<small>Kommt von ' + ANDERER + '</small>' : '') + '<small data-wert>••••••••</small></span><div class="g-reihe"><button class="g-knopf leise" data-var="' + i + '">Zeigen</button>' + (fest ? '' : '<button class="g-knopf leise" data-varweg="' + i + '">Entfernen</button>') + '</div></div>').join('') + (p.vars.length ? '' : '<div class="g-zeile">Noch keine da.</div>') + '<button class="g-knopf leise" id="varneu" style="margin:10px 0 12px">Dazulegen</button></section></div>'};
  main.innerHTML = reiterTeil(teil) + TEIL[teil](); reiterBinden(p, teil);
  if ($('meld')) $('meld').onclick = () => { S.logs.p = p.id; location.hash = 'logs'; };
  if (!teil){ miniVon(p); const live = $('lram') ? serverBinden(p.id, x => ({ram:x.ram*GB, cpu:x.cpu, kerne:x.kerne, max:x.darf*1048576})) : () => {}; main.gStand = () => { const x = pr(p.id), n = summe(x); if ($('kruf').querySelector('.gross span').textContent !== zahl(n)) miniVon(x); setzKenn('kruf', zahl(n), n ? 'in den letzten 24 Stunden' : 'Noch nichts los'); live(); }; }
  const schalte = k => mach(k, async () => { const aus = !p.aus; if (aus) await tu('app-aus', {id:p.id, aus}); else await vorhang({titel:'Wird <b>gestartet.</b>', text:'„' + p.name + '“ ist gleich wieder da.', schritte:['Einschalten','Antwort abwarten'], fertig:'Ist <b>wieder da.</b>'}, () => tu('app-aus', {id:p.id, aus})); zeig(true); if (aus) Gnista.meldung('„' + p.name + '“ ist angehalten.', {zurueck:() => mach(null, async () => { await tu('app-aus', {id:p.id, aus:false}); zeig(true); })}); });
  if ($('bildneu')) $('bildneu').onclick = () => mach($('bildneu'), async () => { await tu('app-bild-neu', {id:p.id}); zeig(true); Gnista.meldung('Das neue Bild kommt in ein paar Minuten.'); });
  for (const k of ['schalter', 'schalter2']) if ($(k)) $(k).onclick = () => schalte($(k));
  klick(main, 'mb', (n, k) => mach(k, async () => { await tu('app-speicher', {id:p.id, mb:Number(n)}); zeig(true); Gnista.meldung('Die App darf jetzt höchstens ' + inMB(Number(n)) + ' nehmen.'); }));
  $('los').onclick = () => fassungHoch(p); alteBinden([p]); if ($('altewieder')) $('altewieder').onclick = () => mach($('altewieder'), async () => { await tu('app-alte-wieder', {id:p.id}); zeig(true); });
  if ($('knoten')) $('knoten').onclick = () => { const an = !p.db; mach($('knoten'), async () => { await tu('app-verbinden', {id:p.id, an}); zeig(true); Gnista.meldung(an ? 'Verbunden. Die Zugangsdaten liegen jetzt bei den Geheimnissen.' : 'Getrennt. Die Datenbank selbst bleibt in ' + ANDERER + ' liegen.', {zurueck:() => mach(null, async () => { await tu('app-verbinden', {id:p.id, an:!an}); zeig(true); })}); }); };
  klick(main, 'var', (i, k) => mach(null, async () => { const w = k.closest('.g-zeile').querySelector('[data-wert]'), auf = k.textContent === 'Zeigen'; w.textContent = auf ? (await tu('app-zeigen', {id:p.id, name:p.vars[i][0]})).wert || 'Leer' : '••••••••'; k.textContent = auf ? 'Verstecken' : 'Zeigen'; }));
  klick(main, 'varweg', (i, k) => mach(k, async () => { const name = p.vars[i][0], {wert} = await tu('app-zeigen', {id:p.id, name}); await tu('app-geheimnis-weg', {id:p.id, name}); zeig(true); Gnista.meldung(name + ' ist weg.', {zurueck:() => mach(null, async () => { await tu('app-geheimnis', {id:p.id, name, wert}); zeig(true); })}); }));
  klick(main, 'heimweg', (ziel, k) => mach(k, async () => { await tu('app-heimnetz', {id:p.id, ziel, an:false}); zeig(true); })); if ($('heimneu')) $('heimneu').onclick = () => fenster('Welches Gerät <b>darf sie erreichen?</b>', [['ziel','Adresse, z. B. 192.168.2.10 oder 192.168.2.10:8080','','text']], 'Erlauben', async w => { await tu('app-heimnetz', {id:p.id, ziel:w.ziel, an:true}); zeig(true); });
  if ($('varneu')) $('varneu').onclick = () => fenster('Was kommt <b>dazu?</b>', [['name','Name','','text'],['wert','Wert','','text']], 'Dazulegen', async w => { if (!w.name) return 'Der Name fehlt noch.'; await tu('app-geheimnis', {id:p.id, ...w}); zeig(true); });
  if ($('weg')) Gnista.halten($('weg'), () => mach($('weg'), async () => { await tu('app-weg', {id:p.id}); if (S.logs.p === p.id) S.logs.p = ''; location.hash = 'projekte'; Gnista.meldung('„' + p.name + '“ ist gelöscht.', {ms:12000, zurueck:() => mach(null, async () => { await tu('app-wieder', {id:p.id}); zeig(); })}); }));
}

/* Vorhang: Das Licht steigt, während etwas passiert, mindestens ein paar Sekunden. Geht es schief, ist er sofort weg */
async function vorhang(o, tun){
  const v = document.createElement('div'); v.id = 'vorhang'; v.setAttribute('popover', 'manual'); v.setAttribute('role', 'status'); v.innerHTML = '<i class="licht"></i><div><h2>' + o.titel + '</h2><p>' + esc(o.text) + '</p><ol class="stufen"></ol><button type="button" class="g-knopf glas">Überspringen</button></div>'; (dialog.open ? dialog : document.body).append(v); v.showPopover();
  const knopf = v.querySelector('button'), N = o.schritte.length, takt = ruhig.matches ? 60 : 2500, warte = ms => new Promise(r => setTimeout(r, ms)); knopf.style.visibility = 'hidden'; let da = false, eile = false, x = 0, z = Date.now(), alt = -1, uhr = 0;
  /* Dauert es länger, steht da, was gerade passiert und seit wann */
  const seit0 = Date.now(), wort = v.querySelector('p'), melde = setInterval(async () => { if (da) return void (wort.textContent = o.text); let t = ''; try { t = (await (await fetch('/api/lage')).json()).text || ''; } catch {} const s = Math.round((Date.now() - seit0)/1000); if (da || s < N*takt/1000) return; wort.textContent = (t || 'Das dauert gerade länger als sonst.') + ' Läuft seit ' + (s < 90 ? s + ' Sekunden.' : Math.round(s/60) + ' Minuten.'); }, 1000);
  const weg = () => { clearInterval(uhr); clearInterval(melde); v.remove(); };
  const gezeigt = new Promise(gut => { knopf.onclick = () => { eile = true; gut(); }; const mal = () => { const jetzt = Date.now(); x = Math.min(da ? N : N - .02, x + (jetzt - z)/takt); z = jetzt; const k = Math.floor(x); v.style.setProperty('--p', (x/N).toFixed(3)); if (k !== alt){ alt = k; v.querySelector('ol').innerHTML = o.schritte.map((t, i) => '<li class="' + (i < k ? 'fertig' : i === k ? 'jetzt' : '') + '">' + t + '</li>').join(''); } if (x >= N) gut(); }; mal(); uhr = setInterval(mal, 120); });
  try { const r = await tun(); da = true; wort.textContent = o.text; knopf.style.visibility = ''; await gezeigt; clearInterval(uhr); if (!eile){ v.style.setProperty('--p', 1); knopf.style.visibility = 'hidden'; v.querySelector('h2').innerHTML = o.fertig; Gnista.geschafft(v.querySelector('h2'), {weit:90}); await warte(ruhig.matches ? 700 : 1900); } if (!ruhig.matches) await v.animate([{opacity:1}, {opacity:0}], {duration:260, easing:'ease-out', fill:'forwards'}).finished; weg(); return r; } catch (e){ weg(); throw e; }
}

/* Fenster mit Feldern: [name, Beschriftung, Wert, Art]. tun darf warten. Geht etwas nicht, steht es im Fenster */
function fenster(titel, felder, knopf, tun, mehr){
  dialog.innerHTML = '<h2>' + titel + '</h2><form class="g-formular" novalidate>' + felder.map(([n, t, w, a]) => a === 'janein' ? '<label class="g-haken"><input type="checkbox" name="' + esc(n) + '"' + (w ? ' checked' : '') + '>' + esc(t) + '</label>' : '<label>' + esc(t) + '<input name="' + esc(n) + '" autocomplete="off"' + (a === 'passwort' ? ' spellcheck="false" autocapitalize="off"' : '') + ' value="' + esc(w === null || w === undefined ? '' : w) + '"' + (a === 'zahl' || a === 'geld' ? ' inputmode="decimal"' : a === 'tag' ? ' placeholder="29.12.2026"' : '') + '></label>').join('') + '<p class="fehler" role="alert" hidden></p><div class="g-reihe" style="gap:10px"><button class="g-knopf glut">' + esc(knopf) + '</button><button type="button" class="g-knopf leise" data-zu>Abbrechen</button>' + (mehr ? '<button type="button" class="g-knopf leise" data-mehr>' + esc(mehr[0]) + '</button>' : '') + '</div></form>';
  const f = dialog.querySelector('form');
  absenden(f, knopf, () => { const w = {}; felder.forEach(([n, , , a]) => { const i = f.elements.namedItem(n); w[n] = a === 'janein' ? i.checked : i.value; }); return tun(w); });
  if (mehr) f.querySelector('[data-mehr]').onclick = () => { dialog.close(); mehr[1](); };
  dialog.showModal();
}
function absenden(f, knopf, tun){
  const e = f.querySelector('.fehler'), k = f.querySelector('.g-knopf.glut'); let an = false;
  f.querySelector('[data-zu]').onclick = () => dialog.close();
  f.onsubmit = async x => { x.preventDefault(); if (an) return; an = true; k.disabled = true; k.textContent = 'Moment …'; e.hidden = true; let m = ''; try { m = await tun(t => { k.textContent = t; }); } catch (z){ m = z.message; } an = false; k.disabled = false; k.textContent = knopf; if (!f.isConnected) return; if (m){ e.textContent = m; e.hidden = false; return; } dialog.close(); };
}

/* Einen Ordner vom Computer nehmen */
const UNNOETIG = /(^|\/)(node_modules|\.git|\.next|\.nuxt|\.cache|\.turbo|\.svelte-kit|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/;
const ordnerFeld = () => '<fieldset class="ablage"><legend>Ordner oder ZIP<span class="maus"> hierher ziehen</span></legend><input type="file" id="ordnerwahl" webkitdirectory multiple hidden><input type="file" id="zipwahl" accept=".zip,application/zip" hidden><div class="g-reihe"><button type="button" class="g-knopf leise" id="ordnerknopf">Ordner auswählen</button><button type="button" class="g-knopf leise" id="zipknopf">ZIP auswählen</button></div><span class="hilfe" id="ordnerwort" role="status">Mit allem, was zu deiner Website oder App gehört.</span></fieldset>';
function ordnerBinden(gewaehlt){
  const w = {dateien:[]}, da = (l, n) => { const alt = dialog.querySelector('.fehler'); if (alt) alt.hidden = true; w.dateien = l.filter(d => !UNNOETIG.test(d.webkitRelativePath)); $('ordnerwort').textContent = '„' + n + '“, ' + (w.dateien.length === 1 ? 'eine Datei' : zahl(w.dateien.length) + ' Dateien') + ', ' + groesse(w.dateien.reduce((a, d) => a + d.size, 0)); if (gewaehlt) gewaehlt(n.replace(/\.zip$/i, '')); };
  const zip = async z => { w.dateien = []; const wort = $('ordnerwort'); wort.textContent = 'ZIP wird gelesen …'; try { const l = await zipLesen(z); if (wort.isConnected) da(l, z.name); } catch (e){ wort.textContent = e.message; } };
  $('ordnerknopf').onclick = () => $('ordnerwahl').click(); $('zipknopf').onclick = () => $('zipwahl').click();
  $('ordnerwahl').onchange = () => { const l = [...$('ordnerwahl').files]; if (l.length) da(l, l[0].webkitRelativePath.split('/')[0]); };
  $('zipwahl').onchange = async () => { const z = $('zipwahl').files[0]; if (!z) return; await zip(z); if ($('zipwahl')) $('zipwahl').value = ''; };
  w.nimm = async e => { const z = e.length === 1 && e[0].isFile && /\.zip$/i.test(e[0].name); if (z) return zip(await alsDatei(e[0])); $('ordnerwort').textContent = 'Wird gelesen …'; const l = []; await sammeln(e, l); if (!$('ordnerwort')) return; if (!l.length) return void ($('ordnerwort').textContent = 'Darin ist keine Datei.'); da(l, e.length === 1 ? e[0].name : e.length + ' Sachen'); };
  ablage = w.nimm; return w;
}
/* Vom Schreibtisch hineinziehen. ablage nimmt es, solange ein passendes Fenster offen ist. Sonst öffnet Ole das richtige. Ohne das würde der Browser die Datei einfach öffnen und Ole wäre weg */
let ablage = null; const alsDatei = e => new Promise((gut, schlecht) => e.file(gut, schlecht));
async function sammeln(l, raus){ for (const e of l){ if (UNNOETIG.test(e.fullPath)) continue; if (e.isFile){ const d = await alsDatei(e); raus.push({webkitRelativePath:e.fullPath.replace(/^\//, ''), size:d.size, hol:async () => d}); } else { const r = e.createReader(); for (;;){ const t = await new Promise((gut, schlecht) => r.readEntries(gut, schlecht)); if (!t.length) break; await sammeln(t, raus); } } } }
{ const dateien = e => [...e.dataTransfer?.types || []].includes('Files'), kann = () => dialog.open ? !!ablage : !UB && S && S.auftakt < 0 && !document.querySelector('dialog[open]'); let weg = 0;
  addEventListener('dragover', e => { if (!dateien(e)) return; e.preventDefault(); const k = kann(); e.dataTransfer.dropEffect = k ? 'copy' : 'none'; document.documentElement.classList.toggle('zieht', k); clearTimeout(weg); weg = setTimeout(() => document.documentElement.classList.remove('zieht'), 250); });
  addEventListener('drop', e => { if (!dateien(e)) return; e.preventDefault(); if (!kann()) return; let l = [...e.dataTransfer.items].map(x => x.webkitGetAsEntry?.()).filter(Boolean); if (!l.length) l = [...e.dataTransfer.files].map(d => ({isFile:true, name:d.name, fullPath:'/' + d.name, file:gut => gut(d)})); if (!l.length) return; if (!dialog.open){ const p = ort.startsWith('p-') && pr(ort.slice(2).split('/')[0]); if (p){ S.wieNeu = 'ordner'; fassungHoch(p); } else neuesProjekt(); } mach(null, async () => ablage(l)); });
  dialog.addEventListener('close', () => { ablage = null; }); }
/* Eine ZIP-Datei wird hier im Browser ausgepackt und dann Datei für Datei hochgeladen, genau wie ein Ordner */
async function zipLesen(z){
  const nein = t => { throw new Error(t); }, KAPUTT = 'Diese ZIP-Datei ist kaputt oder keine echte ZIP. Pack sie nochmal neu.', les = async (a, b) => new DataView(await z.slice(a, b).arrayBuffer());
  const ab = Math.max(0, z.size - 65557), e = await les(ab, z.size); let p = e.byteLength - 22; while (p >= 0 && e.getUint32(p, true) !== 0x06054b50) p--; if (p < 0) nein(KAPUTT);
  const n = e.getUint16(p + 10, true), lang = e.getUint32(p + 12, true), start = e.getUint32(p + 16, true); if (n === 65535 || start === 0xffffffff) nein('Diese ZIP-Datei ist zu groß. Nimm stattdessen den Ordner.'); if (start + lang > ab + p) nein(KAPUTT);
  const v = await les(start, start + lang), l = []; let q = 0, ganz = 0;
  for (let i = 0; i < n; i++){
    if (q + 46 > v.byteLength || v.getUint32(q, true) !== 0x02014b50) nein(KAPUTT);
    const flag = v.getUint16(q + 8, true), art = v.getUint16(q + 10, true), gepackt = v.getUint32(q + 20, true), size = v.getUint32(q + 24, true), nl = v.getUint16(q + 28, true), ort = v.getUint32(q + 42, true), roh = new Uint8Array(v.buffer, q + 46, Math.min(nl, v.byteLength - q - 46)), unix = v.getUint32(q + 38, true) >>> 28;
    q += 46 + nl + v.getUint16(q + 30, true) + v.getUint16(q + 32, true); let name; try { name = new TextDecoder('utf-8', {fatal:true}).decode(roh); } catch { name = new TextDecoder('windows-1252').decode(roh); } name = name.replaceAll('\\', '/');
    if (name.startsWith('/') || /^[a-z]:/i.test(name) || name.split('/').includes('..')) nein('In dieser ZIP-Datei stecken Pfade, die woanders hinzeigen. Sie wird nicht ausgepackt.');
    if (name.endsWith('/') || /(^|\/)__MACOSX\//.test(name) || UNNOETIG.test(name) || unix === 10) continue;
    if (flag & 1) nein('Diese ZIP-Datei hat ein Passwort. Pack sie ohne Passwort.'); if (art !== 0 && art !== 8) nein('Diese ZIP-Datei ist auf eine Art gepackt, die ' + OLE + ' nicht kennt. Pack sie mit Windows neu.');
    if ((ganz += size) > 1e9) nein('Die ZIP-Datei ist zu groß, ausgepackt höchstens 1 GB.');
    l.push({webkitRelativePath:name, size, hol:async () => {
      const k = await les(ort, ort + 30); if (k.byteLength < 30 || k.getUint32(0, true) !== 0x04034b50) nein(KAPUTT); const a = ort + 30 + k.getUint16(26, true) + k.getUint16(28, true), b = z.slice(a, a + gepackt); if (!art) return b.size === size ? b : nein(KAPUTT);
      const teile = []; let da = 0; try { const r = b.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); for (;;){ const {done, value} = await r.read(); if (done) break; da += value.length; if (da > size){ r.cancel().catch(() => {}); break; } teile.push(value); } } catch { nein(KAPUTT); } return da === size ? new Blob(teile) : nein(KAPUTT); }});
  }
  if (!l.length) nein('In dieser ZIP-Datei ist nichts drin.'); if (l.length > 20000) nein('In dieser ZIP-Datei sind zu viele Dateien.'); return l;
}
async function hochladen(l, sag){
  if (!l.length) throw new Error('Wähl zuerst einen Ordner oder eine ZIP aus.'); const {auftrag} = await tu('app-auftrag'); let n = 0, i = 0;
  await Promise.all(Array.from({length:6}, async () => { while (i < l.length){ const d = l[i++]; await rufe('PUT', '/api/hochladen?auftrag=' + auftrag + '&pfad=' + encodeURIComponent(d.webkitRelativePath), d.hol ? await d.hol() : d); sag('Lädt hoch, ' + Math.floor(++n/l.length*100) + ' %'); } })).catch(e => { i = l.length; throw e; });
  sag('Moment …'); return auftrag;
}
function fassungHoch(p){
  let art = S.wieNeu || 'code'; dialog.innerHTML = '<h2>Was ist <b>neu?</b></h2><form class="g-formular" novalidate><div class="g-reihe" role="group" aria-label="Wie">' + pillen([['code','Code einfügen'],['ordner','Alles neu']], art, 'wie') + '</div>'
    + '<div class="feld" id="wcode"><label>Neuer Code<textarea name="code" class="code" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" placeholder="Hier alles einfügen"></textarea></label><label>Welche Datei wird ersetzt?<select name="datei" disabled><option>Moment …</option></select><span class="hilfe">Alle anderen Dateien bleiben, wie sie sind.</span></label></div><div class="feld" id="wordner">' + ordnerFeld() + '</div>'
    + '<label>In einem Satz<input name="text" autocomplete="off" maxlength="140" placeholder="Zum Beispiel: Neue Preise"></label><label class="g-haken"><input type="checkbox" name="putzt"' + (S.putzt ? ' checked' : '') + '>Alte Fassungen danach löschen</label><p class="fehler" role="alert" hidden></p><div class="g-reihe" style="gap:10px"><button class="g-knopf glut">Online stellen</button><button type="button" class="g-knopf leise" data-zu>Abbrechen</button></div></form>';
  const f = dialog.querySelector('form'), F = n => f.elements.namedItem(n), w = ordnerBinden(), wie = a => { art = S.wieNeu = a; $('wcode').hidden = a !== 'code'; $('wordner').hidden = a === 'code'; f.querySelectorAll('[data-wie]').forEach(b => { b.type = 'button'; b.setAttribute('aria-pressed', b.dataset.wie === a); }); f.querySelector('.fehler').hidden = true; };
  const hinein = w.nimm; ablage = l => { wie('ordner'); return hinein(l); }; klick(f, 'wie', wie); wie(art); F('putzt').onchange = () => { S.putzt = F('putzt').checked; };
  tu('app-dateien', {id:p.id}).then(({dateien, haupt}) => { if (!f.isConnected) return; F('datei').innerHTML = dateien.map(d => '<option' + (d === haupt ? ' selected' : '') + '>' + esc(d) + '</option>').join(''); F('datei').disabled = !dateien.length; }).catch(() => { if (f.isConnected) wie('ordner'); });
  absenden(f, 'Online stellen', async sag => { const text = F('text').value, putzt = F('putzt').checked; let r;
    if (art === 'code'){ if (!F('code').value.trim()) return 'Füg zuerst den neuen Code ein.'; if (F('datei').disabled) return 'Einen Moment noch, die Dateien werden gelesen.'; r = await tu('app-einfuegen', {id:p.id, datei:F('datei').value, inhalt:F('code').value, text, putzt}); }
    else r = await tu('app-fassung', {id:p.id, eingang:await hochladen(w.dateien, sag), text, putzt});
    zuschauen(r.fassung); }); dialog.showModal(); if (art === 'code') F('code').focus();
}
/* Alte Fassungen auf einmal wegräumen, für ein Projekt oder für alle */
const alte = l => l.filter(p => { const v = vom(p); return v.some(s => s.stand === 'online') && v.some(s => ['frueher','fehler'].includes(s.stand)); });
const alteKnopf = l => alte(l).length ? '<button class="g-knopf hell" id="alteweg">Alte löschen: halten</button>' : '';
function alteBinden(l){ if ($('alteweg')) Gnista.halten($('alteweg'), () => mach($('alteweg'), async () => { const weg = []; for (const p of alte(l)) weg.push([p.id, (await tu('app-alte-weg', {id:p.id})).weg]); const n = weg.reduce((a, x) => a + x[1].length, 0); zeig(true); Gnista.meldung(n === 1 ? 'Eine alte Fassung ist gelöscht.' : n + ' alte Fassungen sind gelöscht.', {ms:12000, zurueck:() => mach(null, async () => { for (const [id, fassungen] of weg) await tu('app-alte-wieder', {id, fassungen}); zeig(true); })}); })); }

/* Neues Projekt */
function neuesProjekt(){
  const E = S.entwurf; dialog.innerHTML = '<h2>Was soll <b>online?</b></h2><form class="g-formular" novalidate>' + ordnerFeld() + '<label>Name<input name="name" autocomplete="off" maxlength="60" value="' + esc(E.name) + '" aria-describedby="adr"><span class="hilfe" id="adr"></span></label><fieldset><legend>Soll sie sich etwas merken?</legend><label class="g-haken"><input type="checkbox" name="db"' + (E.db ? ' checked' : '') + '>Ja, mit einer Datenbank aus ' + ANDERER + '</label></fieldset><p class="fehler" role="alert" hidden></p><div class="g-reihe" style="gap:10px"><button class="g-knopf glut">Online bringen</button><button type="button" class="g-knopf leise" data-zu>Abbrechen</button></div></form>';
  const f = dialog.querySelector('form'), n = f.elements.namedItem('name');
  const adr = () => { $('adr').textContent = (kurz(n.value) || 'name') + ENDE + S.hinten; }; adr();
  f.oninput = () => { E.name = n.value; E.db = f.elements.namedItem('db').checked; adr(); };
  const w = ordnerBinden(o => { if (!n.value.trim()){ n.value = o.replace(/[-_]+/g, ' ').replace(/^./, z => z.toUpperCase()); f.oninput(); } });
  absenden(f, 'Online bringen', async sag => { const id = kurz(n.value); if (!w.dateien.length) return 'Wähl zuerst einen Ordner oder eine ZIP aus.'; const m = !id ? 'Ein Name fehlt noch.' : pr(id) ? 'Den Namen gibt es schon. Nimm einen anderen.' : ''; if (m){ n.setAttribute('aria-invalid', true); n.focus(); return m; }
    const eingang = await hochladen(w.dateien, sag); if (E.db) sag('Datenbank wird angelegt …'); const r = await tu('app-neu', {name:n.value, eingang, db:E.db}); S.entwurf = {name:'', db:false}; zuschauen(r.fassung); });
  dialog.showModal();
}

/* Datenbank */
const waehl = id => { const p = pr(id); S.db.p = id; S.db.tabelle = p && p.tabellen[0] ? p.tabellen[0].name : ''; S.db.suche = ''; S.db.antwort = null; S.db.sql = S.db.tabelle ? 'select *\nfrom ' + inSql(S.db.tabelle) : ''; };
const inSql = n => /^[a-z_][a-z0-9_]*$/.test(n) ? n : '"' + n.replace(/"/g, '""') + '"';
const alsTag = v => String(v).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3.$2.$1');
const wertHtml = (v, a) => v === null || v === undefined ? '' : a === 'janein' ? (v ? 'Ja' : 'Nein') : a === 'tag' ? esc(alsTag(v)) : a === 'geld' ? zahl(v, 2) + ' €' : a === 'zahl' ? String(v).replace('.', ',') : esc(typeof v === 'object' ? JSON.stringify(v) : String(v).length > 200 ? String(v).slice(0, 200) + ' …' : v);
const ART = {zahl:'Zahl', geld:'Betrag', text:'Text', janein:'Ja/Nein', tag:'Datum'};
const istZahl = a => a === 'zahl' || a === 'geld';
/* Was hinter den Reitern Tabellen, Leute und Dateien liegt */
const INHALT = {
  tabellen:['Eine Tabelle ist eine Liste, zum Beispiel alle Bestellungen. Jede Zeile ist ein Eintrag.', 'Etwas eintragen', () => eintragen(), (p, wo) => datenbank(p, wo)],
  leute:['Alle, die sich bei deiner App anmelden können. Brauchst du nur, wenn sie einen Login hat.', 'Jemanden eintragen', () => einladen(), (p, wo) => leute(p, wo)],
  dateien:['Fotos und Dokumente, die zu deiner App gehören.', 'Ordner anlegen', () => ordner(), (p, wo) => dateien(p, wo)]};
async function eintragen(){ if (S.db.reiter){ S.db.reiter = 0; zeig(true); } if (!pr(S.db.p).tabellen.length) return neueTabelle(); await S.db.laedt; if ($('zeileneu')) $('zeileneu').click(); }
const passwort = () => { const z = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(15)); return [...r].map((x, i) => (i && i % 5 === 0 ? '-' : '') + z[x % z.length]).join(''); };
function einladen(){ fenster('Wer darf <b>rein?</b>', [['name','Name','','text'],['mail','E-Mail','','text'],['passwort','Passwort zum Weitergeben',passwort(),'passwort']], 'Eintragen', async w => { const id = S.db.p, r = await tu('einladen', {id, ...w}); zeig(true); Gnista.meldung(w.name.trim() + ' kann sich jetzt anmelden. Gib das Passwort selbst weiter, Valv schickt noch keine E-Mails.', {ms:12000, zurueck:() => mach(null, async () => { await tu('ausladen', {id, wer:r.id}); zeig(true); })}); }); }
function ordner(){ fenster('Wie heißt der <b>Ordner?</b>', [['name','Name','','text'],['offen','Alle dürfen ihn sehen',false,'janein']], 'Anlegen', async w => { await tu('ordner-neu', {id:S.db.p, ...w}); zeig(true); Gnista.meldung('„' + w.name.trim() + '“ ist da.'); }); }
function neueTabelle(){
  const zeile = (a, b) => '<div class="spalte"><input aria-label="Name der Spalte" autocomplete="off" placeholder="Spalte" value="' + a + '"><select aria-label="Art der Spalte">' + [['text','Text'],['zahl','Zahl'],['geld','Betrag'],['janein','Ja/Nein'],['tag','Datum']].map(([w, t]) => '<option value="' + w + '"' + (w === b ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>';
  dialog.innerHTML = '<h2>Neue <b>Tabelle</b></h2><form class="g-formular" novalidate><label>Name<input name="name" autocomplete="off" placeholder="Zum Beispiel: Termine"></label><fieldset><legend>Was steht in jeder Zeile?</legend><div id="spalten">' + zeile('Name', 'text') + zeile('Tag', 'tag') + zeile('Preis', 'geld') + '</div><button type="button" class="g-knopf leise" id="spalteneu">Noch eine Spalte</button><span class="hilfe">Leere Felder lässt Valv weg. Eine Nummer bekommt jede Zeile von selbst.</span></fieldset><p class="fehler" role="alert" hidden></p><div class="g-reihe" style="gap:10px"><button class="g-knopf glut">Anlegen</button><button type="button" class="g-knopf leise" data-zu>Abbrechen</button></div></form>';
  const f = dialog.querySelector('form'); $('spalteneu').onclick = () => { $('spalten').insertAdjacentHTML('beforeend', zeile('', 'text')); $('spalten').lastChild.firstChild.focus(); };
  absenden(f, 'Anlegen', async () => { const r = await tu('tab-neu', {id:S.db.p, name:f.elements.namedItem('name').value, spalten:[...$('spalten').children].map(z => ({name:z.children[0].value, art:z.children[1].value}))}); S.db.tabelle = r.tabelle; S.db.suche = ''; S.db.reiter = 0; zeig(true); Gnista.meldung('Die Tabelle „' + r.tabelle + '“ ist da.'); }); dialog.showModal();
}
/* Eigene Abfragen in SQL braucht kaum jemand, deshalb führt nur ein leiser Knopf dorthin */
const datenbank = (p, wo) => { const an = S.db.reiter, um = i => { S.db.reiter = i; datenbank(pr(S.db.p), wo); };
  wo.innerHTML = (an ? '<button class="g-knopf leise" id="umab" style="margin-bottom:14px">Zurück zu den Tabellen</button>' : '') + '<div id="innen"></div>' + (an || p.tabellen.length ? '' : '<button class="textknopf" id="umab">Eigene Abfrage in SQL</button>'); [tabellen, abfrage][an](p, $('innen'));
  wo.onclick = e => { if (e.target.id === 'umab') um(an ? 0 : 1); }; };

/* Valv: Start */
const zeilen = p => p.tabellen.reduce((a, t) => a + t.zeilen, 0);
function datenbanken(){
  const n = S.projekte.length, letzte = Math.max(0, ...S.projekte.map(p => p.sicher[0] || 0)), offen = S.projekte.filter(p => !p.sicher.length), alt = S.projekte.filter(p => p.sicher.length && Date.now() - p.sicher[0] > 2*TAG);
  const titel = !S.bereit.da ? 'Gleich <b>geht’s los.</b>' : !n ? 'Noch ist <b>Platz.</b>' : offen.length ? 'Noch nicht <b>gesichert.</b>' : alt.length ? 'Zeit zum <b>Sichern.</b>' : 'Alles <b>gesichert.</b>';
  const unter = !S.bereit.da ? S.bereit.text : !n ? 'Leg deine erste Datenbank an. Sie liegt auf deinem ' + je('PC', 'Server') + ', und nur du kommst heran.' : offen.length ? (offen.length === 1 ? 'Von „' + esc(offen[0].name) + '“ gibt' : 'Von ' + zahl(offen.length) + ' Datenbanken gibt') + ' es noch keine Kopie. Ein Klick auf „Jetzt sichern“ reicht.' : (n === 1 ? 'Eine Datenbank läuft.' : n + ' Datenbanken laufen.') + (letzte ? ' Letzte Sicherung: ' + seit(letzte).replace(/\.$/, '') + '.' : '');
  buehne({art:'gross', titel, unter, schau:n ? gewoelbe() : '', tun:'<button class="g-knopf glut" id="neu"' + (S.bereit.da ? '' : ' disabled') + '>Neue Datenbank</button>' + (n ? '<button class="g-knopf hell" id="sichern">Jetzt sichern</button>' : '')});
  /* Alles gemessen: was drin ist, wer sich anmelden kann und wie viel Platz belegt ist */
  const belegt = () => [S.projekte.map(p => [p, p.bytes]), S.projekte.reduce((a, p) => a + Math.max(0, p.server.platte - p.bytes), 0)];
  const werte = () => { const z = S.projekte.reduce((a, p) => a + zeilen(p), 0), l = S.projekte.reduce((a, p) => a + p.leute, 0), [b, e] = groesse(S.projekte.reduce((a, p) => a + p.bytes, 0)).split(' '); return [[zahl(z), '', z === 1 ? 'Eintrag in allen Tabellen' : 'Einträge in allen Tabellen'], [zahl(l), '', l === 1 ? 'Person kann sich anmelden' : 'Leute können sich anmelden'], [b, e, 'sind belegt']]; };
  const achtung = S.nas?.an && S.nas.grund ? 'Die zweite Kopie auf dem NAS klappt gerade nicht.' : S.fremd.length ? 'Im Ordner „Sicherungen“ liegt etwas, das zu keiner Datenbank hier gehört.' : '';
  main.innerHTML = (achtung ? '<p class="g-hinweis wichtig" style="margin-bottom:14px">' + achtung + ' <a href="#sicherungen" style="color:inherit">Ansehen</a></p>' : '') + (n ? zahlen(werte()) + '<div class="paar"><section><h2>Zuletzt <b>passiert</b></h2>' + verlauf(S.passiert.slice(0, 5).map(([w, p, t, s]) => [wannKurz(w), p, t, s])) + '</section><section><h2>Wer braucht <b>wie viel?</b></h2><div id="band"></div><p class="g-leise">So viel Platz ist für deine ' + (n === 1 ? 'Datenbank' : 'Datenbanken') + ' eingeplant.</p></section></div>' + ersteUnten() : erste());
  if (n){ platzLive(...belegt()); main.gStand = () => { zahlenLive(werte()); platzLive(...belegt()); $('schau').querySelectorAll('.fach').forEach(e => { const p = pr(e.dataset.id), k = e.querySelector('small'); if (p && k.textContent !== fachWort(p)) k.textContent = fachWort(p); }); }; }
  ersteBinden();
  $('neu').onclick = neueDatenbank; if (n) $('sichern').onclick = () => mach($('sichern'), () => sichern());
}
/* Ohne Namen alles, sonst nur eine */
async function sichern(p){ await vorhang({titel:'Wird <b>gesichert.</b>', text:p ? '„' + p.name + '“ mit Tabellen, Leuten und Dateien.' : 'Alle Tabellen, Leute und Dateien.', schritte:['Tabellen','Leute und Logins','Dateien'], fertig:p ? 'Ist <b>gesichert.</b>' : 'Alles <b>gesichert.</b>'}, () => tu('db-sichern', p ? {id:p.id} : {})); zeig(true); }

/* Einen früheren Stand holen: erst auswählen, dann noch einmal fragen */
const kopienSatz = p => p.sicher.length ? 'Zuletzt ' + seit(p.sicher[0]).replace(/\.$/, '') + '. ' + stueck(p.sicher.length, 'Stand', 'Stände') + ' zur Auswahl.' : 'Noch keine Sicherung. Die erste kommt heute Nacht um 2.';
const tagWort = w => { const t = Math.round((new Date().setHours(0,0,0,0) - new Date(w).setHours(0,0,0,0))/TAG); return t < 1 ? 'Heute' : t < 2 ? 'Gestern' : new Date(w).toLocaleDateString('de-DE', {weekday:'long', day:'numeric', month:'long'}); };
function zurueckspielen(p){
  dialog.innerHTML = '<h2>Welchen Stand <b>zurückholen?</b></h2><p class="g-leise" style="margin:10px 0 0">„' + esc(p.name) + '“ sieht dann wieder aus wie damals, mit Leuten und Dateien. Der jetzige Stand wird vorher gesichert.</p><div id="reise"' + (p.sicher.length < 2 ? ' class="eins"' : '') + '></div><p class="fehler" role="alert" hidden></p><div class="g-reihe" style="margin-top:10px"><button class="g-knopf leise" data-zu>Abbrechen</button></div>';
  dialog.querySelector('[data-zu]').onclick = () => dialog.close(); dialog.showModal();
  Gnista.zeitreise($('reise'), {neuesterGeht:true, wort:'Zurückholen: halten', staende:p.sicher.map(w => ({titel:tagWort(w), zeit:uhr(w) + ' Uhr'})), zurueck:async i => { const f = dialog.querySelector('.fehler'); f.hidden = true;
    try { await vorhang({titel:'Wird <b>zurückgespielt.</b>', text:'Der jetzige Stand geht dabei nicht verloren.', schritte:['Jetzigen Stand sichern','Alten Stand holen','Zurückspielen'], fertig:'Ist <b>wieder da.</b>'}, () => tu('db-zurueckspielen', {id:p.id, wann:p.sicher[i]})); dialog.close(); zeig(true); Gnista.meldung('Zurückgespielt. Der Stand davor liegt bei den Sicherungen.'); } catch (e){ f.textContent = e.message; f.hidden = false; } }});
}

/* Valv: alle Sicherungen an einem Ort */
function sicherungen(){
  const n = S.projekte.length;
  buehne({titel:'Deine <b>Sicherungen.</b>', unter:'Jede Nacht um 2 macht Valv von selbst eine Kopie von allem.', tun:n ? '<button class="g-knopf glut" id="sichern">Jetzt sichern</button>' : ''});
  main.innerHTML = n || S.nas || S.fremd.length || S.weg.length ? '<div class="g-dash">' + (n ? '<section class="g-karte w12"><h2>Deine Datenbanken</h2>' + S.projekte.map((p, i) => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(p.name) + '<small>' + kopienSatz(p) + '</small></span><span class="g-reihe">' + (p.sicher.length && Date.now() - p.sicher[0] > 2*TAG ? '<span class="g-marke">Schon länger her</span>' : '') + (p.sicher.length ? '<button class="g-knopf leise" data-holen="' + i + '" aria-label="' + esc(p.name) + ' zurückholen">Zurückholen</button>' : '') + '</span></div>').join('') + '</section>' : '')
    + (S.weg.length ? '<section class="g-karte w12"><h2>Gelöscht, aber noch da</h2>' + S.weg.map((d, i) => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(d.name) + '<small>' + (d.bis > Date.now() ? 'Bis ' + new Date(d.bis).toLocaleDateString('de-DE', {weekday:'long', day:'numeric', month:'long'}) + ', ' + uhr(d.bis) + ' zurückholbar. In der Nacht danach räumt Valv sie weg.' : 'Valv räumt sie in der nächsten Nacht weg.') + '</small></span><span class="g-reihe"><button class="g-knopf hell" data-wieder="' + i + '" aria-label="' + esc(d.name) + ' zurückholen">Zurückholen</button><button class="g-knopf leise" data-ganz="' + i + '" aria-label="' + esc(d.name) + ' endgültig löschen">Endgültig löschen</button></span></div>').join('') + '</section>' : '')
    + (S.nas || S.fremd.length ? '<section class="g-karte w12"><h2>' + (S.nas ? 'Zweite Kopie' : 'Gefunden') + '</h2>' + (S.nas ? '<div class="g-zeile"><span>Auf dem NAS<small>' + (!S.nas.an ? 'Noch nicht eingerichtet. Das macht server/nas-einrichten.sh auf dem Server.' : S.nas.grund ? esc(S.nas.grund) + ' Valv versucht es jede Stunde wieder.' + (S.nas.gut ? ' Zuletzt geklappt: ' + seit(S.nas.gut).replace(/\.$/, '') + '.' : '') : S.nas.gut ? 'Verschlüsselt, zuletzt ' + seit(S.nas.gut).replace(/\.$/, '') + '.' : 'Kommt nach der nächsten Sicherung.') + '</small></span><span class="g-marke ' + (S.nas.an ? S.nas.grund ? 'gefahr' : S.nas.gut ? 'gut' : '' : '') + '">' + (S.nas.an ? S.nas.grund ? 'Geht nicht' : S.nas.gut ? 'Aktuell' : 'Wartet' : 'Fehlt noch') + '</span></div>' : '') + S.fremd.map((f, i) => '<div class="g-zeile"><span>' + esc(f.name) + '<small>Liegt im Ordner „Sicherungen“, gehört aber zu keiner Datenbank hier. Stand: ' + seit(f.sicher[0]).replace(/\.$/, '') + '.</small></span><span class="g-reihe"><button class="g-knopf leise" data-fremd="' + i + '">Einlesen</button><button class="g-knopf leise" data-kopien="' + i + '" aria-label="Sicherungen von ' + esc(f.name) + ' löschen">Löschen</button></span></div>').join('') + '</section>' : '') + '</div>' : '<div id="feld"></div>';
  if (!n && !S.nas && !S.fremd.length && !S.weg.length) leer($('feld'), 'Noch <b>nichts zu sichern.</b>', 'Leg eine Datenbank an, dann kommt jede Nacht eine Kopie.', 'Neue Datenbank', neueDatenbank);
  klick(main, 'wieder', (i, k) => mach(k, async () => { const d = S.weg[i]; if (!d) return; await vorhang({titel:'Kommt <b>zurück.</b>', text:'„' + d.name + '“ mit Tabellen, Leuten und Dateien.', schritte:['Datenbank starten','Logins und Dateien'], fertig:'Ist <b>wieder da.</b>'}, () => tu('db-wieder', {id:d.id, kern:d.kern})); waehl(d.id); location.hash = 'd-' + d.id; }));
  klick(main, 'ganz', i => { const d = S.weg[i]; if (d) fenster('„' + esc(d.name) + '“ <b>endgültig löschen?</b>', d.kopien ? [['kopien', d.kopien === 1 ? 'Auch die eine Sicherung davon löschen' : 'Auch die ' + d.kopien + ' Sicherungen davon löschen', false, 'janein']] : [], 'Endgültig löschen', async w => { await tu('db-ganz-weg', {kern:d.kern, kopien:!!w.kopien}); zeig(true); Gnista.meldung('„' + d.name + '“ ist endgültig weg.' + (d.kopien && !w.kopien ? ' Die Sicherungen liegen noch hier.' : '')); }); });
  klick(main, 'kopien', i => { const f = S.fremd[i]; if (f) fenster('Sicherungen von „' + esc(f.name) + '“ <b>löschen?</b>', [], 'Löschen', async () => { await tu('db-ganz-weg', {kern:f.kern, kopien:true}); zeig(true); Gnista.meldung('Die Sicherungen von „' + f.name + '“ sind weg.'); }); });
  klick(main, 'fremd', (i, k) => mach(k, async () => { const f = S.fremd[i]; if (!f) return; const r = await vorhang({titel:'Wird <b>eingelesen.</b>', text:'„' + f.name + '“ mit Tabellen, Leuten und Dateien.', schritte:['Datenbank anlegen','Tabellen und Leute','Dateien'], fertig:'Ist <b>wieder da.</b>'}, () => tu('db-einlesen', {kern:f.kern, wann:f.sicher[0]})); waehl(r.id); location.hash = 'd-' + r.id; Gnista.meldung('Eingelesen. Apps, die sie nutzen, brauchen den neuen Schlüssel: Stell sie in ' + ANDERER + ' einmal neu online.', {ms:12000}); }));
  if (!n) return; $('sichern').onclick = () => mach($('sichern'), () => sichern());
  klick(main, 'holen', i => S.projekte[i] && zurueckspielen(S.projekte[i]));
}
function neueDatenbank(){ fenster('Was willst du <b>ablegen?</b>', [['name','Name','','text'],['verbinden','Gleich mit ' + ANDERER + ' verbinden',true,'janein']], 'Anlegen', async w => { const id = kurz(w.name); if (!id) return 'Ein Name fehlt noch.'; if (pr(id)) return 'Den Namen gibt es schon. Nimm einen anderen.'; const r = await vorhang({titel:'Wird <b>angelegt.</b>', text:'„' + w.name.trim() + '“ ist gleich fertig.', schritte:['Eigener kleiner Server','Tabellen','Logins und Dateien'], fertig:'Ist <b>da.</b>'}, () => tu('db-neu', w)); waehl(r.id); location.hash = 'd-' + r.id; }); }

/* Valv: eine Datenbank */
/* Davor liegen die neuesten Einträge der ersten Tabelle als Zettel. Spalten, die nach Passwort oder Schlüssel klingen, bleiben weg */
const ZETTEL = new Map(), GEHEIM = /pass|pwd|kennwort|schl(ü|ue)ssel|token|secret|geheim|hash|api.?key|(^|_)(key|pin|code|salt)$/i;
const offenesFach = p => '<div class="offenfach" id="gross"><div class="fach">' + fach(p) + '</div><ol class="zettel" id="zettel" aria-hidden="true">' + (ZETTEL.get(p.id)?.html || '') + '</ol></div>';
async function zettelHolen(p){
  const t = p.tabellen[0], marke = t ? t.name + ' ' + t.zeilen : ''; if (ZETTEL.get(p.id)?.marke === marke) return; let html = '';
  if (t?.zeilen) try { const r = await tu('tab-zeilen', {id:p.id, tabelle:t.name, suche:'', ab:0}), Z = r.zeilen.slice(0, 3);
    const da = r.spalten.map((s, i) => ({...s, i})).filter(s => !GEHEIM.test(s.name) && s.art !== 'janein' && (s.i || r.spalten.length === 1) && !Z.some(z => z[s.i] && typeof z[s.i] === 'object')), kopf = da.find(s => s.art === 'text') || da[0];
    if (kopf) html = Z.map((z, i) => '<li style="--i:' + i + '"><b>' + (wertHtml(z[kopf.i], kopf.art) || 'Ohne Namen') + '</b>' + da.filter(s => s !== kopf).slice(0, 2).map(s => wertHtml(z[s.i], s.art)).filter(Boolean).join(', ') + '</li>').join(''); } catch { return; }
  ZETTEL.set(p.id, {marke, html}); if ($('zettel') && ort.split('/')[0] === 'd-' + p.id){ $('zettel').innerHTML = html; szene = ''; }
}
function eineDatenbank(p, teil){
  const I = INHALT[teil || 'tabellen']; if (S.db.p !== p.id) waehl(p.id);
  const v = p.db ? p.app ? ['Verbunden mit ' + ANDERER, 'Deine App kennt Adresse und Schlüssel schon. Hier musst du nichts tun.', 'Trennen'] : ['Wartet auf ' + ANDERER, 'Bring dort eine App mit dem Namen „' + esc(p.name) + '“ online, dann verbinden sich beide von selbst.', 'Nicht mehr warten'] : ['Noch nicht verbunden', 'Verbinde sie, dann bekommt deine App in ' + ANDERER + ' Adresse und Schlüssel von selbst.', 'Verbinden'];
  buehne({art:'form', schau:offenesFach(p), zurueck:zurueck('datenbanken', 'Alle Datenbanken'), titel:'<b>' + esc(p.name) + '</b>', unter:I ? I[0] : 'Sicherungen, Verbindung und Grenzen. Im Alltag brauchst du das nicht.', tun:I ? '<button class="g-knopf glut" id="erst">' + I[1] + '</button>' : ''}); zettelHolen(p);
  const voll = p.server.voll ? '<p class="g-hinweis wichtig" style="margin:0 0 14px">Der Platz ist voll. Lesen, Löschen und Anmelden gehen weiter, Neues wird abgelehnt. Lösch etwas oder gib ihr unter „Einstellungen“ mehr Platz.</p>' : '';
  if (I){ main.innerHTML = reiterTeil(teil) + voll + '<div id="feld"></div>'; reiterBinden(p, teil); $('erst').onclick = I[2]; return I[3](p, $('feld')); }
  const platz = () => groesse(pr(p.id).bytes) + ' sind belegt.';
  main.innerHTML = reiterTeil(teil) + voll + '<div class="g-dash"><section class="g-karte w7"><h2>Sicherungen</h2><div class="g-zeile"><span>Jede Nacht um 2<small>' + kopienSatz(p) + '</small></span><div class="g-reihe"><button class="g-knopf leise" id="sichern">Jetzt sichern</button>' + (p.sicher.length ? '<button class="g-knopf leise" id="holen">Zurückholen</button>' : '') + '</div></div><h2 style="margin-top:26px">Verbindung</h2><div class="g-zeile"><span style="overflow-wrap:anywhere">Adresse<small>' + esc(p.adresse) + '</small></span></div><div class="g-zeile"><span style="overflow-wrap:anywhere">Geheimer Schlüssel<small data-wert>••••••••</small></span><div class="g-reihe"><button class="g-knopf leise" id="auf">Zeigen</button><button class="g-knopf" id="neuS">Ersetzen: halten</button></div></div><div class="g-zeile"><span>' + v[0] + '<small>' + v[1] + '</small></span><div class="g-reihe">' + (p.db ? hin('smedja', ANDERER + ' öffnen') : '') + '<button class="g-knopf leise" id="knoten">' + v[2] + '</button></div></div></section><section class="g-karte w5"><h2>Grenzen</h2>' + (p.server.eigen ? wertzeile('Arbeitsspeicher', 'Höchstens, zusammen mit Logins und Dateien.', inMB(p.server.mb), pillen(S.stufen.map(n => [String(n), inMB(n)]), String(p.server.mb), 'mb')) + wertzeile('Platz', '<span id="belegt">' + platz() + '</span>', inMB(p.server.platte/1048576), pillen(S.platten.map(n => [String(n), inMB(n)]), String(p.server.platte/1048576), 'platte')) : '<div class="g-zeile"><span>Noch im gemeinsamen Server<small>Der Umzug in den eigenen ging nicht, deshalb läuft alles wie bisher weiter. Schick Claude diese Meldung.</small></span></div>') + '<div class="g-zeile"><span>Datenbank löschen<small>Tabellen, Leute und Dateien verschwinden.</small></span><button class="g-knopf" id="weg">Zum Löschen halten</button></div></section>'
    + '</div>';
  reiterBinden(p, teil); main.gStand = () => { if ($('belegt')) $('belegt').textContent = platz(); }; $('sichern').onclick = () => mach($('sichern'), () => sichern(p)); if ($('holen')) $('holen').onclick = () => zurueckspielen(p);
  klick(main, 'mb', (n, k) => mach(k, async () => { await tu('db-speicher', {id:p.id, mb:Number(n)}); zeig(true); Gnista.meldung('„' + p.name + '“ darf jetzt höchstens ' + inMB(Number(n)) + ' nehmen.'); }));
  klick(main, 'platte', (n, k) => mach(k, async () => { await tu('db-platte', {id:p.id, mb:Number(n)}); zeig(true); Gnista.meldung('„' + p.name + '“ hat jetzt höchstens ' + inMB(Number(n)) + ' Platz.'); }));
  const w = main.querySelector('[data-wert]'); $('auf').onclick = () => mach(null, async () => { const a = $('auf').textContent === 'Zeigen'; w.textContent = a ? (await tu('db-zeigen', {id:p.id})).wert : '••••••••'; $('auf').textContent = a ? 'Verstecken' : 'Zeigen'; });
  Gnista.halten($('neuS'), () => mach($('neuS'), async () => { await tu('db-schluessel', {id:p.id}); zeig(true); Gnista.meldung(p.db && p.app ? 'Neuer Schlüssel ist da. Damit er überall ankommt, stell deine App in ' + ANDERER + ' einmal neu online.' : 'Neuer Schlüssel ist da. Trag ihn in deinem Code ein.', {ms:12000}); }));
  $('knoten').onclick = () => { const an = !p.db; mach($('knoten'), async () => { await tu('db-verbinden', {id:p.id, an}); zeig(true); Gnista.meldung(an ? p.app ? 'Verbunden.' : 'Wartet jetzt auf eine App mit dem gleichen Namen.' : 'Getrennt. Deine Daten bleiben hier.', {zurueck:() => mach(null, async () => { await tu('db-verbinden', {id:p.id, an:!an}); zeig(true); })}); }); };
  Gnista.halten($('weg'), () => mach($('weg'), async () => { await tu('db-weg', {id:p.id}); if (S.projekte[0]) waehl(S.projekte[0].id); location.hash = 'datenbanken'; Gnista.meldung('„' + p.name + '“ ist gelöscht. Eine Woche lang kannst du sie unter „Sicherungen“ zurückholen.', {ms:12000, zurueck:() => mach(null, async () => { await tu('db-wieder', {id:p.id}); zeig(); })}); }));
}

/* Ole: Adressen */
function adressen(){
  buehne({titel:'Wo ist es <b>zu finden?</b>', unter:'Die Adresse tippt man im Browser ein, um deine App zu öffnen. ' + je('Im Moment gehen alle nur auf diesem PC.', 'Alle gehen nur in deinem Heimnetz.'), tun:'<button class="g-knopf glut" id="neu">Adresse dazulegen</button>'});
  main.innerHTML = '<section class="g-karte">' + S.adressen.map((a, i) => '<div class="g-zeile adresse">' + mini(pr(a.p)) + '<span><a class="ziel" target="_blank" rel="noopener" href="' + WEB + esc(a.name + S.hinten) + '/">' + esc(a.name + S.hinten) + '</a><small>' + esc(pr(a.p).name) + '</small></span><span class="g-marke gut">' + je('Nur auf diesem PC', 'Nur im Heimnetz') + '</span>' + (a.fest ? '<span class="g-leise">Gehört dazu</span>' : '<button class="g-knopf leise" data-a="' + i + '">Entfernen</button>') + '</div>').join('') + (S.adressen.length ? '' : '<div class="g-zeile">Noch keine Adresse.</div>') + '</section><p class="g-hinweis" style="margin-top:14px">' + je('Eigene Adressen im Internet kommen später, wenn dein Server da ist.', 'Adressen im Internet gibt es hier absichtlich nicht.') + '</p>';
  $('neu').onclick = () => S.projekte.length ? neueAdresse() : neuesProjekt();
  klick(main, 'a', (i, k) => mach(k, async () => { const a = S.adressen[i]; await tu('adresse-weg', {name:a.name}); zeig(true); Gnista.meldung(a.name + ' ist weg.', {zurueck:() => mach(null, async () => { await tu('adresse-neu', {name:a.name, id:a.p}); zeig(true); })}); }));
}
function neueAdresse(){ fenster('Welche <b>Adresse?</b>', [['name','Adresse, zum Beispiel fahrrad' + ENDE,'','text']], 'Dazulegen', async w => { if (!w.name.trim()) return 'Die Adresse fehlt noch.'; const r = await tu('adresse-neu', {name:w.name, id:$('ziel').value}); zeig(true); Gnista.meldung(r.name + ' führt jetzt zu deiner App.'); });
  const l = document.createElement('label'); l.innerHTML = 'Führt zu<select id="ziel">' + [...S.projekte].reverse().map(p => '<option value="' + p.id + '">' + esc(p.name) + '</option>').join('') + '</select>'; dialog.querySelector('.fehler').before(l); }
const leer = (wo, t, s, k, tun) => { wo.innerHTML = '<div class="g-leer g-kachel" style="padding:44px 24px"><i class="lichtfleck" aria-hidden="true"></i><h2>' + t + '</h2><p>' + s + '</p><button class="g-knopf">' + k + '</button></div>'; wo.querySelector('button').onclick = tun; };
function tabellen(p, wo){
  const T = p.tabellen, D = S.db; if (!T.length) return leer(wo, 'Noch <b>keine Tabellen.</b>', 'Leg eine an, zum Beispiel für Termine oder Bestellungen.', 'Tabelle anlegen', neueTabelle);
  if (!T.some(t => t.name === D.tabelle)) D.tabelle = T[0].name; const hier = D.tabelle, id = p.id; let t = null, ab = 0, nr = 0;
  wo.innerHTML = '<div class="db"><div style="min-width:0"><ol class="g-liste tabs">' + T.map(({name:n, zeilen:z}) => '<li><button data-t="' + esc(n) + '" aria-current="' + (n === hier) + '" style="' + (n === hier ? '' : 'background:var(--flaeche)') + '">' + esc(n) + '<small>' + zahl(z) + (z === 1 ? ' Zeile' : ' Zeilen') + '</small></button></li>').join('') + '</ol><button class="g-knopf hell" id="tabneu" style="margin-top:10px">Neue Tabelle</button><br><button class="textknopf" id="umab">Eigene Abfrage in SQL</button></div><div style="min-width:0"><div class="werkzeug"><div class="g-suche" id="suchfeld"><input id="dbsuche" aria-label="In der Tabelle suchen" placeholder="In ' + esc(hier) + ' suchen" value="' + esc(D.suche) + '"></div><button class="g-knopf" id="zeileneu" hidden>Neuer Eintrag</button></div><div class="g-daten" tabindex="0" role="region" aria-label="' + esc(hier) + '"><table><thead id="kopfzeile"></thead><tbody id="zeilen"></tbody></table></div><div class="g-nichts" id="nichts" hidden><h2></h2><p>Gesucht wird in allen Spalten dieser Tabelle.</p><button class="g-knopf hell" id="suchleer">Suche leeren</button></div><p class="g-leise" id="keine" role="status" style="margin-top:14px">Moment …</p><div class="g-reihe" id="blatt" hidden style="margin-top:10px"><button class="g-knopf hell" data-bl="-100">Zurück</button><button class="g-knopf hell" data-bl="100">Weiter</button></div></div></div>';
  const male = () => { if (!$('zeilen')) return; const q = D.suche.trim(), taste = Math.min(1, t.spalten.length - 1);
    $('kopfzeile').innerHTML = '<tr>' + t.spalten.map((s, i) => '<th scope="col" class="' + (istZahl(s.art) && i ? 'zahl ' : '') + ((i === 0 && t.spalten.length > 1) || i > 3 ? 'weg' : '') + '">' + esc(s.name) + '<small>' + ART[s.art] + '</small></th>').join('') + '</tr>';
    $('zeilen').innerHTML = t.zeilen.map((z, k) => '<tr>' + z.map((v, i) => { const a = t.spalten[i].art, w = wertHtml(v, a); return '<td class="' + (istZahl(a) && i ? 'zahl ' : '') + ((i === 0 && z.length > 1) || i > 3 ? 'weg' : '') + '">' + (i === taste && t.schluessel ? '<button data-z="' + k + '">' + (w || 'Leer') + '</button>' : w) + '</td>'; }).join('') + '</tr>').join('');
    $('keine').textContent = t.zeilen.length ? (q ? zahl(t.treffer) + ' von ' + zahl(t.gesamt) + ' Zeilen. ' : '') + (t.treffer > 100 ? 'Zeile ' + zahl(ab + 1) + ' bis ' + zahl(ab + t.zeilen.length) + '. ' : '') + (t.schluessel ? q ? '' : 'Tipp auf einen Namen, um die ganze Zeile zu sehen und zu ändern.' : 'Diese Tabelle hat keine eindeutige Nummer, deshalb kannst du sie hier nur ansehen.') : q ? '' : 'Noch keine Zeilen.'; { const n = q && !t.zeilen.length; $('nichts').hidden = !n; wo.querySelector('.g-daten').hidden = n; if (n) $('nichts').firstChild.innerHTML = 'Nichts zu <b>„' + esc(q) + '“.</b>'; }
    $('blatt').hidden = t.treffer <= 100; const [vor, nach] = $('blatt').children; vor.disabled = !ab; nach.disabled = ab + 100 >= t.treffer; klick($('zeilen'), 'z', k => bearbeiten(Number(k))); };
  const hol = async () => { const n = ++nr; try { const r = await tu('tab-zeilen', {id, tabelle:hier, suche:D.suche, ab}); if (n !== nr || !wo.isConnected || S.db.tabelle !== hier || S.db.p !== id) return; t = r; male(); } catch (e){ if ($('keine') && n === nr) $('keine').textContent = e.message; } };
  const felder = z => t.spalten.map((s, i) => [s, i]).filter(([s, i]) => !s.fest && !(i === 0 && t.schluessel && (s.vonSelbst || z))).map(([s, i]) => [s.name, s.name, z ? z[i] === null ? '' : s.art === 'tag' ? alsTag(z[i]) : istZahl(s.art) ? String(z[i]).replace('.', ',') : typeof z[i] === 'object' ? JSON.stringify(z[i]) : z[i] : s.art === 'janein' ? false : '', s.art]);
  const wieder = () => { if (inTabellen()) zeig(true); };
  const bearbeiten = k => { const alt = t.zeilen[k], key = alt[0], F = felder(alt), vorher = Object.fromEntries(F.map(([n, , w]) => [n, w])); fenster('Zeile ' + esc(key), F, 'Speichern', async w => { await tu('zeile-aendern', {id, tabelle:hier, schluessel:key, werte:w}); wieder(); Gnista.meldung('Gespeichert.', {zurueck:() => mach(null, async () => { await tu('zeile-aendern', {id, tabelle:hier, schluessel:key, werte:vorher}); wieder(); })}); }, ['Löschen', () => mach(null, async () => { const {zeile} = await tu('zeile-weg', {id, tabelle:hier, schluessel:key}); wieder(); Gnista.meldung('Zeile ' + key + ' ist weg.', {zurueck:() => mach(null, async () => { await tu('zeile-zurueck', {id, tabelle:hier, zeile}); wieder(); })}); })]); };
  D.laedt = hol(); let uhr; const feld = Gnista.suchfeld($('suchfeld'), q => { if (q === D.suche) return; D.suche = q; ab = 0; clearTimeout(uhr); uhr = setTimeout(hol, 250); }); $('suchleer').onclick = () => { feld.setzen(''); feld.feld.focus(); }; klick(wo, 't', n => { D.tabelle = n; D.suche = ''; tabellen(pr(id), wo); }); klick(wo, 'bl', n => { ab = Math.max(0, ab + Number(n)); hol(); }); $('tabneu').onclick = neueTabelle;
  $('zeileneu').onclick = async () => { await D.laedt; if (t) fenster('Neu in <b>' + esc(hier) + '</b>', felder(null), 'Dazulegen', async w => { await tu('zeile-neu', {id, tabelle:hier, werte:w}); D.suche = ''; wieder(); }); };
}
function abfrage(p, wo){
  const T = p.tabellen, D = S.db, n = T.some(t => t.name === D.tabelle) ? D.tabelle : T[0]?.name, B = n ? [['Alles aus ' + n, 'select *\nfrom ' + inSql(n)], ['Wie viele?', 'select count(*)\nfrom ' + inSql(n)]] : [];
  wo.innerHTML = '<p class="g-leise" style="margin:0 0 14px">Hier stellst du deinen Daten Fragen in der Sprache SQL. Du kannst sie nicht? Tipp einfach auf ein Beispiel. Vorsicht: Damit lässt sich auch etwas ändern oder löschen, und das geht nicht rückgängig. Sichere vorher.</p><section class="g-kachel sql"><textarea id="sql" aria-label="Abfrage in SQL" spellcheck="false" autocapitalize="off" autocomplete="off">' + esc(D.sql) + '</textarea><div class="beispiele">' + B.map((b, i) => '<button class="g-pille" data-b="' + i + '">' + esc(b[0]) + '</button>').join('') + '</div><button class="g-knopf glut" id="fragen" style="align-self:start">Fragen</button></section><div id="antwort" role="status" style="margin-top:14px"></div>';
  const male = r => { if ($('antwort')) $('antwort').innerHTML = typeof r === 'string' ? '<p class="g-hinweis wichtig" style="overflow-wrap:anywhere">' + esc(r) + '</p>' : !r ? '' : !r.spalten.length ? '<p style="font-weight:550;margin:20px 0 12px">Erledigt.' + (r.betroffen ? ' ' + zahl(r.betroffen) + (r.betroffen === 1 ? ' Zeile' : ' Zeilen') + ' geändert.' : '') + '</p>' : '<p style="font-weight:550;margin:20px 0 12px">' + zahl(r.gesamt) + (r.gesamt === 1 ? ' Zeile' : ' Zeilen') + (r.gesamt > 200 ? ', die ersten 200 siehst du hier' : '') + '</p>' + (r.zeilen.length ? '<div class="g-daten" tabindex="0" role="region" aria-label="Antwort"><table><thead><tr>' + r.spalten.map(([n, a], i) => '<th scope="col" class="' + (istZahl(a) && i ? 'zahl' : '') + '">' + esc(n) + '</th>').join('') + '</tr></thead><tbody>' + r.zeilen.map(z => '<tr>' + z.map((v, i) => '<td class="' + (istZahl(r.spalten[i][1]) && i ? 'zahl' : '') + '">' + wertHtml(v, r.spalten[i][1]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : ''); };
  const los = () => mach($('fragen'), async () => { try { D.antwort = await tu('abfrage', {id:p.id, sql:D.sql}); } catch (e){ D.antwort = e.message; } male(D.antwort); });
  $('sql').oninput = e => { D.sql = e.target.value; }; $('sql').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); los(); } }; $('fragen').onclick = los; klick(wo, 'b', i => { D.sql = $('sql').value = B[i][1]; los(); }); male(D.antwort);
}
const SPAETER = '<span class="g-marke" style="white-space:nowrap">Kommt später</span>';
function leute(p, wo){
  wo.innerHTML = '<div class="g-dash"><section class="g-karte w8"><h2>Wer sich anmelden kann</h2><div id="leuteliste"><div class="g-zeile">Moment …</div></div></section><section class="g-karte"><h2>So kommt man rein</h2>' + [['Code per E-Mail','Kein Passwort nötig'],['Passwort','Mindestens 10 Zeichen'],['Google','Mit dem Google-Konto']].map(([t, s], i) => '<div class="g-zeile" style="flex-wrap:nowrap"><span>' + t + '<small>' + s + '</small></span>' + (i === 1 ? '<button class="g-schalter" data-weg="1" aria-label="' + t + '" aria-pressed="' + p.wege[1] + '"><i></i></button>' : SPAETER) + '</div>').join('') + '<div class="g-zeile" style="flex-wrap:nowrap"><span>Sich selbst eintragen<small>' + (p.offen ? 'Jeder, der deine App öffnet, kann sich ein Konto anlegen.' : 'Nein, nur du trägst hier Leute ein.') + '</small></span><button class="g-schalter" data-offen="1" aria-label="Sich selbst eintragen" aria-pressed="' + p.offen + '"><i></i></button></div></section></div>';
  mach(null, async () => { const {leute:L} = await tu('leute', {id:p.id}); if (!$('leuteliste') || S.db.p !== p.id) return; $('leuteliste').innerHTML = L.length ? L.map((x, i) => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(x.name) + '<small>' + esc(x.mail) + ', ' + (x.zuletzt ? 'zuletzt da: ' + seit(x.zuletzt) : 'war noch nicht da') + '</small></span><button class="g-knopf" data-raus="' + i + '">Entfernen: halten</button></div>').join('') : '<div class="g-zeile">Noch niemand. Oben kannst du jemanden eintragen.</div>'; $('leuteliste').querySelectorAll('[data-raus]').forEach(b => Gnista.halten(b, () => mach(b, async () => { const x = L[b.dataset.raus]; await tu('ausladen', {id:p.id, wer:x.id}); zeig(true); Gnista.meldung(x.name + ' ist raus.'); }))); });
  klick(wo, 'offen', (_, b) => mach(b, async () => { await tu('offen', {id:p.id, an:!p.offen}); zeig(true); }));
  klick(wo, 'weg', (_, b) => mach(b, async () => { const an = !p.wege[1]; await tu('weg', {id:p.id, an}); zeig(true); if (!an) Gnista.meldung('Jetzt kann sich niemand mehr anmelden.'); }));
}
const mengen = b => zahl(b.zahl) + (b.zahl === 1 ? ' Datei, ' : ' Dateien, ') + groesse(b.bytes);
function dateien(p, wo){
  wo.innerHTML = '<p class="g-leise">Moment …</p>'; mach(null, async () => { const {ordner:L} = await tu('ordner', {id:p.id}); if (!wo.isConnected || S.db.p !== p.id) return; if (!L.length) return leer(wo, 'Noch <b>keine Ordner.</b>', 'Leg einen an, dann ist Platz für Fotos und Dokumente.', 'Ordner anlegen', ordner);
    const b = L.reduce((a, x) => a + x.bytes, 0), [gz, ge] = groesse(b).split(' '); wo.innerHTML = '<div class="g-dash"><section class="g-karte w8"><h2>Ordner</h2>' + L.map((x, i) => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(x.name) + '<small>' + mengen(x) + '</small><small data-wort>' + (x.offen ? 'Für alle sichtbar' : 'Nur für dein Projekt') + '</small></span><div class="g-reihe" style="align-items:center"><button class="g-knopf leise" data-auf="' + i + '">Öffnen</button><button class="g-schalter" data-o="' + i + '" aria-label="' + esc(x.name) + ' für alle sichtbar" aria-pressed="' + x.offen + '"><i></i></button></div></div>').join('') + '</section><section class="g-kachel g-kennzahl"><h2>Belegt</h2><p class="gross">' + gz + ' <small>' + ge + '</small></p><p>in ' + (L.length === 1 ? 'einem Ordner' : L.length + ' Ordnern') + '</p></section></div>';
    klick(wo, 'auf', i => ordnerAuf(p, L[i])); klick(wo, 'o', (i, k) => mach(k, async () => { await tu('ordner-offen', {id:p.id, ordner:L[i].id, offen:!L[i].offen}); zeig(true); })); });
}
/* Ein Ordner von innen: ansehen, dazulegen, holen, löschen */
function ordnerAuf(p, o){
  const O = {id:p.id, ordner:o.id}, weg = n => '/api/datei?' + new URLSearchParams({...O, datei:n}); dialog.innerHTML = '<h2><b>' + esc(o.name) + '</b></h2><input type="file" id="dateiwahl" multiple hidden><div id="dateiliste" style="margin:18px 0"><div class="g-zeile">Moment …</div></div><p class="g-leise" id="dateiwort" role="status"></p><div class="g-reihe" style="gap:10px;margin-top:14px"><button class="g-knopf glut" id="dateineu">Datei dazulegen</button><button class="g-knopf leise" data-zu>Fertig</button></div>';
  const hol = () => mach(null, async () => { const {dateien:L} = await tu('dateien', O); if (!$('dateiliste')) return; $('dateiliste').innerHTML = L.map((x, i) => '<div class="g-zeile"><span style="overflow-wrap:anywhere">' + esc(x.name) + '<small>' + groesse(x.bytes) + ', ' + seit(x.wann) + '</small></span><div class="g-reihe"><a class="g-knopf leise" download href="' + esc(weg(x.name)) + '">Holen</a><button class="g-knopf" data-dw="' + i + '">Löschen: halten</button></div></div>').join('') || '<div class="g-zeile">Noch leer. Zieh Dateien einfach hierher.</div>'; $('dateiliste').querySelectorAll('[data-dw]').forEach(b => Gnista.halten(b, () => mach(b, async () => { await tu('datei-weg', {...O, datei:L[b.dataset.dw].name}); $('dateiwort').textContent = 'Gelöscht.'; hol(); }))); });
  dialog.querySelector('[data-zu]').onclick = () => { dialog.close(); if (teilJetzt() === 'dateien') zeig(true); }; $('dateineu').onclick = () => $('dateiwahl').click();
  const hinein = l => mach($('dateineu'), async () => { let n = 0; try { for (const d of l){ $('dateiwort').textContent = '„' + d.name + '“ wird hochgeladen …'; await rufe('PUT', weg(d.name), d); n++; } $('dateiwort').textContent = n === 1 ? 'Ist da.' : n + ' Dateien sind da.'; } catch (e){ $('dateiwort').textContent = '„' + l[n].name + '“: ' + e.message; } $('dateiwahl').value = ''; hol(); }); $('dateiwahl').onchange = () => hinein([...$('dateiwahl').files]); ablage = async l => hinein(await Promise.all(l.filter(e => e.isFile).map(alsDatei))); hol(); dialog.showModal();
}

/* Bauen dauert oft nur eine Sekunde. Wer es selbst angestoßen hat, sieht trotzdem in Ruhe zu, wie die Form wächst. Zeiten und Mitschrift bleiben echt, Fehler kommen sofort */
const JE = 3000, STEHT = 2000, gestartet = new Map(), zuschauen = f => { gestartet.set(f, {x:0, z:Date.now(), voll:0}); location.hash = 'stand-' + f; };
/* Wie weit ist es wirklich, in Schritten von 0 bis 4? Gezeigt wird höchstens ein Schritt je JE, auch wenn das Bauen längst weiter ist. So springt nichts */
const echt = s => { if (s.stand === 'online') return 4; const k = Math.max(0, SCHRITTE.findIndex(x => (s.prozent || 0) < x[1])), ab = k ? SCHRITTE[k - 1][1] : 0; return Math.min(3.98, k + ((s.prozent || 0) - ab)/(SCHRITTE[k][1] - ab)); };
const weiter = s => { const g = gestartet.get(s.id); if (!g || ruhig.matches) return echt(s); const jetzt = Date.now(); g.x = Math.max(g.x, Math.min(echt(s), g.x + (jetzt - g.z)/JE)); g.z = jetzt; if (g.x >= 4 && !g.voll) g.voll = jetzt; return g.x; };
const schautNoch = s => { const g = gestartet.get(s.id); return s.stand === 'online' && !!g && !ruhig.matches && Date.now() - g.z < 15000 && (!g.voll || Date.now() - g.voll < STEHT); };
const schritt = s => s.stand === 'laeuft' ? SCHRITTE.findIndex(x => (s.prozent || 0) < x[1]) : s.stand === 'fehler' ? 1 : 4;
function standSeite(s){
  const p = pr(s.p), id = s.id, los = s.stand === 'laeuft' || schautNoch(s), kaputt = s.stand === 'fehler', titel = los ? 'Wird <b>gebaut.</b>' : kaputt ? 'Ging <b>nicht.</b>' : s.stand === 'online' ? p.aus ? 'Ist <b>angehalten.</b>' : 'Ist <b>online.</b>' : 'War mal <b>online.</b>', davor = S.staende.some(x => x.p === s.p && x.stand === 'online');
  const unter = kaputt ? esc(s.grund || 'Etwas ist schiefgegangen.') + (davor ? ' Die Fassung davor läuft weiter.' : '') : los ? '' : s.stand === 'online' ? p.aus ? 'Die App ist angehalten. Auf der Seite von „' + esc(p.name) + '“ kannst du sie wieder starten.' : 'Das ist die Fassung, die man unter ' + adressLink(p) + ' sieht. In ' + sekunden(s.dauer) + ' gebaut.' : 'Diese Fassung liegt noch bereit und ist gleich wieder da.', raus = '<button class="g-knopf hell" id="fweg">Zum Löschen halten</button>', neu = '<button class="g-knopf glut" id="neuf">Neue Fassung online stellen</button><button class="g-knopf hell" id="nochmal">Nochmal versuchen</button>' + raus;
  /* Zwei fertige Fassungen mit Bild lassen sich mit dem Schieber vergleichen. Beim Bauen wächst die letzte bekannte Ansicht aus dem Licht, die neue kennt noch keiner */
  const vorige = vom(p).filter(x => x.nummer < s.nummer && ['online','frueher'].includes(x.stand))[0], bildS = s.foto ? s : los || kaputt ? vorige?.foto ? vorige : s : s, W = ansicht(p, bildS, true);
  const schau = schaufenster(los || kaputt ? {...p, aus:false} : p, los || kaputt ? '<div class="bau' + (kaputt ? ' kaputt' : '') + '"><div class="ahnung">' + W + '</div><div class="wachs">' + W + '</div><u></u></div>' : s.foto && vorige?.foto ? '<div class="vergleich">' + ansicht(p, vorige, true) + '<div class="neu">' + ansicht(p, s, true) + '</div><u></u><em>Vorher</em><em>Diese</em><input type="range" min="0" max="100" value="50" id="schieber" aria-label="Vorher und diese Fassung vergleichen"></div>' : W);
  if (los) buehne({art:'form', bau:true, schau, zurueck:zurueck('p-' + p.id, p.name), titel:'<span id="prozent" class="prozent">0</span><small>%</small>', unter:'', mehr:'<ol class="stufen" id="stufen"></ol>', tun:'<button class="g-knopf glas" id="stopp">Anhalten</button>'});
  else buehne({art:'form', schau, zurueck:zurueck('p-' + p.id, p.name), titel, unter, tun:kaputt ? neu : s.stand === 'frueher' ? '<button class="g-knopf glut" id="holen">Zurückholen</button>' + raus : '<button class="g-knopf glut" id="neuf">Neue Fassung online stellen</button>' + (p.aus ? '' : '<a class="g-knopf hell" id="seite" target="_blank" rel="noopener" href="' + WEB + esc(adresse(p)) + '/">Seite öffnen</a>')});
  main.innerHTML = '<div class="g-dash"><section class="g-kachel w5"><h2>Was drin ist</h2><p class="gross-satz" style="overflow-wrap:anywhere">' + esc(s.text) + '</p><p class="g-leise">' + esc(p.name) + ', ' + seit(s.wann) + '</p>' + (s.stand === 'online' ? '<p class="g-leise">Löschen geht erst, wenn eine andere Fassung online ist.</p>' + (los ? '' : '<p class="g-leise">Hakt etwas? <button class="textknopf" id="nochmal">Dieselbe Fassung nochmal bauen</button></p>') : '') + '</section><section class="g-kachel w7"><h2>Mitschrift</h2><ol class="protokoll" id="protokoll"></ol></section></div>';
  if (kaputt) $('gross').style.setProperty('--p', '41%'); schieberBinden();
  let zl = '', uhr = 0, voll = false, stufe = -1; const knopf = los && $('stopp'), sagKnopf = t => { if (knopf.textContent !== t) knopf.textContent = t; }; if (knopf) knopf.onclick = () => stopp();
  const baut = (pz, k, satz) => { $('prozent').textContent = Math.floor(pz); $('gross').style.setProperty('--p', pz.toFixed(1) + '%'); if ($('unter').textContent !== satz) $('unter').textContent = satz; if (k !== stufe){ stufe = k; $('stufen').innerHTML = SCHRITTE.map((x, i) => '<li class="' + (i < k ? 'fertig' : i === k ? 'jetzt' : '') + '"' + (i === k ? ' aria-current="step"' : '') + '>' + x[0] + '</li>').join(''); } };
  const mal = () => { const s = st(id); if (!s) return; if (los && (s.stand === 'laeuft' || schautNoch(s))){
      const fertig = s.stand === 'online', x = weiter(s), k = Math.min(3, Math.floor(x)), ab = k ? SCHRITTE[k - 1][1] : 0;
      const satz = fertig ? 'Fertig gebaut in ' + sekunden(s.dauer) + (x < 4 ? '. Schau in Ruhe zu.' : '. Alles ist online.') : s.wartet ? s.wartet.speicher ? 'Wartet, bis genug Arbeitsspeicher frei ist. Dann geht es von selbst los.' : !s.wartet.davor ? 'Geht gleich los.' : s.wartet.davor === 1 ? 'Wartet, eine andere Fassung wird gerade noch gebaut. Danach geht es von selbst los.' : 'Wartet, ' + s.wartet.davor + ' andere sind vorher dran. Danach geht es von selbst los.' : p.name + ' wird gebaut, seit ' + sekunden(Math.max(1, Math.round((Date.now() - (s.los || s.wann))/1000)));
      baut(x >= 4 ? 100 : ab + (x - k)*(SCHRITTE[k][1] - ab), x >= 4 ? 4 : k, satz); if (fertig && !voll) sagKnopf('Überspringen'); if (x >= 4 && !voll){ voll = true; sagKnopf('Weiter'); Gnista.geschafft($('gross').firstElementChild, {weit:70}); } }
    const Z = s.zeilen.map(x => '<li class="' + (x[2] || '') + '"><span>' + zahl(x[0], 0) + ' s</span><span>' + esc(x[1]) + '</span></li>').join('') || '<li><span></span><span>Geht gleich los.</span></li>'; if (Z !== zl) $('protokoll').innerHTML = zl = Z; };
  mal(); main.gStand = mal;
  /* Erst wenn die Schau vorbei ist, kommt die fertige Seite */
  const ende = () => { clearInterval(uhr); gestartet.delete(id); if (ort !== 'stand-' + id || main.gStand !== mal) return; zeig(true); Gnista.meldung('„' + p.name + '“ ist online.'); };
  if (los && gestartet.has(id)){ mal.haelt = () => { const s = st(id); return !!s && schautNoch(s); }; uhr = setInterval(() => { if (main.gStand !== mal) return clearInterval(uhr); const s = st(id); if (s && s.stand === 'online' && !schautNoch(s) && !druck) ende(); else mal(); }, 120); }
  if ($('fweg')) Gnista.halten($('fweg'), () => mach($('fweg'), async () => { await tu('app-fassung-weg', {id}); location.hash = seite(p.id, 'fassungen'); Gnista.meldung('Fassung ' + s.nummer + ' ist gelöscht.', {ms:12000, zurueck:() => mach(null, async () => { await tu('app-fassung-wieder', {id}); location.hash = 'stand-' + id; zeig(); })}); }));
  if ($('neuf')) $('neuf').onclick = () => fassungHoch(p);
  if ($('nochmal')) $('nochmal').onclick = () => mach($('nochmal'), async () => { zuschauen((await tu('app-nochmal', {id})).fassung); });
  function stopp(){ return st(id)?.stand === 'online' ? ende() : mach(knopf, async () => { await tu('app-anhalten', {id}); location.hash = 'p-' + p.id; Gnista.meldung('Angehalten. Online hat sich nichts geändert.'); }); }
  if ($('holen')) $('holen').onclick = () => mach($('holen'), async () => { const vorher = S.staende.find(x => x.p === p.id && x.stand === 'online'), r = await vorhang({titel:'Kommt <b>zurück.</b>', text:'Fassung ' + s.nummer + ' von „' + p.name + '“ geht wieder online.', schritte:['Fassung holen','Starten','Online stellen'], fertig:'Ist <b>online.</b>'}, () => tu('app-zurueck', {id})); if (r.fassung !== id){ location.hash = 'stand-' + r.fassung; return; } zeig(true); Gnista.meldung('Zurückgeholt.', vorher ? {zurueck:() => mach(null, async () => { await tu('app-zurueck', {id:vorher.id}); zeig(true); })} : {}); });
}

/* Der Schieber zwischen zwei Fassungen. Einmal kurz zeigt er, dass man ihn bewegen kann */
function schieberBinden(){
  if (!$('schieber')) return; const g = $('gross'), setz = x => g.style.setProperty('--x', x + '%'); let frei = false; $('schieber').oninput = e => { frei = true; setz(e.target.value); };
  if (ruhig.matches || $('schau').className === 'steht') return; let t0 = 0; const zieh = t => { t0 = t0 || t; const u = Math.min(1, (t - t0)/1100); if (frei || !g.isConnected) return; setz(96 - 46*(1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(zieh); }; setz(96); setTimeout(() => requestAnimationFrame(zieh), 350);
}

/* Was die Apps melden. Suchen, Anhalten und Zusammenfassen macht der Baustein */
let logListe = [], logNr = 0;
function logs(){
  buehne({titel:'Was passiert <b>gerade?</b>', unter:'Jede App schreibt mit, was sie gerade tut. Klemmt etwas, schau zuerst hier.'});
  main.innerHTML = '<div id="melder"></div>'; const zeile = z => ({zeit:new Date(z.wann).toLocaleTimeString('de-DE'), quelle:pr(z.p).name, text:z.text, art:z.art || 'info'});
  const P = Gnista.protokoll($('melder'), {name:'Meldungen', zeilen:logListe.filter(z => pr(z.p)).map(zeile)}), wer = $('melder').querySelector('select'), leer = $('melder').querySelector('.leer'); wer.options[0].text = 'Alle Projekte'; wer.setAttribute('aria-label', 'Welches Projekt');
  const satz = () => { leer.textContent = logListe.length ? 'Dazu gibt es gerade nichts.' : 'Noch ist nichts passiert. Öffne eine deiner Seiten, dann steht es hier.'; }; satz();
  for (const p of S.projekte) if (![...wer.options].some(o => o.value === p.name)) wer.append(new Option(p.name, p.name));
  if (pr(S.logs.p)){ wer.value = pr(S.logs.p).name; wer.onchange(); S.logs.p = ''; }
  let holt = false; main.gLog = async () => { if (holt) return; holt = true; let neu = []; try { neu = (await rufe('GET', '/api/verlauf?nach=' + logNr)).zeilen; } catch {} holt = false; if (!neu.length) return; logNr = neu.at(-1).nr; logListe = [...logListe, ...neu].slice(-400); if (!$('melder')) return; satz(); neu.filter(z => pr(z.p)).forEach(z => P.neu(zeile(z))); }; main.gLog();
}
setInterval(() => { if (ort === 'logs' && main.gLog && !document.hidden) main.gLog(); }, 2400);

/* Einstellungen für das ganze Programm. Was zu einem Projekt oder einer Datenbank gehört, steht dort */
const THEMA = [['hell','Hell'],['dunkel','Dunkel'],['geraet','Wie das Gerät']], themaJetzt = () => { try { return localStorage.getItem('thema') || 'hell'; } catch { return 'hell'; } };
function einstellungen(){
  buehne({titel:'Deine <b>Einstellungen.</b>', unter:UB ? 'Was nur eine Datenbank betrifft, steht bei ihr unter „Einstellungen“.' : 'Was nur ein Projekt betrifft, steht dort unter „Einstellungen“.'});
  main.innerHTML = '<div class="g-dash">' + (UB ? '' : '<section class="g-karte w12" id="updates" hidden></section>') + (AM_SERVER ? '<section class="g-karte w7"><h2>Angemeldete Geräte</h2><div id="geraete"><div class="g-zeile">Moment …</div></div><p class="g-hinweis wichtig" id="geraetewort" role="alert" hidden></p><div class="g-zeile" id="allezeile" hidden><span>Alle auf einmal abmelden<small>Auch dieses hier. Danach brauchst du dein Passwort.</small></span><button class="g-knopf leise" id="alleraus">Alle abmelden</button></div><div class="g-zeile"><span>Passwort<small>Gilt für ' + OLE + ' und Valv.</small></span><button class="g-knopf leise" id="pwneu">Ändern</button></div></section>' : '')
    + '<section class="g-karte ' + (AM_SERVER ? 'w5' : 'w12') + '"><h2>Aussehen und Hilfe</h2>' + wertzeile('Hell oder dunkel', '', THEMA.find(x => x[0] === themaJetzt())[1], pillen(THEMA, themaJetzt(), 'thema')) + '<div class="g-zeile"><span>Kurz erklärt<small>Was ' + (UB ? 'Valv' : OLE) + ' macht, in drei kurzen Seiten.</small></span><button class="g-knopf leise" id="erklaer">Ansehen</button></div></section></div>';
  klick(main, 'thema', t => { Gnista.thema(t); try { localStorage.setItem('thema', t); } catch {} main.querySelectorAll('[data-thema]').forEach(b => b.setAttribute('aria-pressed', b.dataset.thema === t)); main.querySelector('.g-wert b').textContent = THEMA.find(x => x[0] === t)[1]; });
  $('erklaer').onclick = () => { S.auftakt = 0; S.getan.weg = false; tu('getan', {k:'weg', wert:false}).catch(() => {}); history.pushState(null, '', '#' + BEREICHE[0][0]); zeig(); scrollTo(0, 0); einblenden(); };
  if (AM_SERVER) geraete(); if (!UB) updates();
}
/* Updates von Ole, Valv und dem Builder. Der Server holt sie selbst, hier sieht man sie und kann sie sofort einspielen. Ohne eingerichteten Dienst bleibt die Karte weg */
async function updates(){
  const K = $('updates'), da = () => K.isConnected, tag = ms => ms ? new Date(ms).toLocaleDateString('sv-SE') : undefined; let U = null, uhr = 0, B = null, wollte = null;
  try { U = (await rufe('GET', '/api/updates')).updates; } catch {} if (!U || !da()) return; K.hidden = false;
  K.innerHTML = '<h2>Updates</h2><div id="ulist"></div><div class="g-zeile" id="uvorlage" hidden><span><span></span><small role="status"></small></span><input type="file" accept=".gz,application/gzip" hidden><button class="g-knopf" id="uvknopf">Datei wählen</button></div><div class="g-zeile"><span>Von selbst einspielen<small>Nachts, wenn niemand arbeitet. Geht etwas schief, läuft die Version davor weiter.</small></span><button class="g-schalter" id="uauto" aria-label="Von selbst einspielen"><i></i></button></div><div class="g-zeile"><span>Nach Updates suchen<small id="uwann" role="status"></small></span><button class="g-knopf leise" id="usehen">Suchen</button></div><div class="g-zeile" id="uzeile" hidden><span>Version davor zurückholen<small>Falls dir das Update nicht gefällt. Daten bleiben, wie sie sind.</small></span><button class="g-knopf" id="uzurueck">Zurückholen: halten</button></div>';
  const los = t => U.wartet === 'holen ' + t.id || U.wartet === 'zurueck ' + t.id, laeuft = () => U.wartet || U.teile.some(t => t.stand === 'laeuft');
  const lage = t => los(t) || t.stand === 'laeuft' ? ['laeuft', {}] : t.stand === 'neu' && t.neu && !t.vorlage ? ['offen', {von:t.nummer, auf:t.neu.nummer, neu:t.neu.punkte}] : t.stand === 'fehler' ? ['fehler', {satz:t.satz}] : t.stand === 'aktuell' || t.vorlage ? ['aktuell', {version:'Version ' + t.nummer, erneuert:tag(t.seit)}] : ['unlesbar', {satz:t.satz || undefined}];
  const male = () => { if (!B) B = Gnista.updates($('ulist'), {liste:U.teile.map(t => { const [stand, x] = lage(t); return {id:t.id, name:t.name, stand, ...x}; }), tun:id => befehl('holen', {teil:id})}); else U.teile.forEach(t => { const [stand, x] = lage(t); B.stand(t.id, stand, x); });
    $('uauto').setAttribute('aria-pressed', U.auto); const g = Math.max(0, ...U.teile.map(t => t.geprueft || 0)); $('uwann').textContent = U.wartet === 'suchen' ? 'Sucht gerade.' : g ? 'Zuletzt ' + seit(g).replace(/\.$/, '') + '.' : 'Noch nicht gesucht.'; $('usehen').disabled = !!laeuft(); $('uzeile').hidden = !U.teile.some(t => t.id === 'ole' && t.zurueck) || !!laeuft();
    const v = U.teile.find(t => t.vorlage), Z = $('uvorlage'); Z.hidden = !v; if (v){ Z.querySelector('span span').textContent = 'Version ' + v.neu?.nummer + ' braucht eine neue Gnista-Vorlage'; Z.querySelector('small').textContent = U.wartet === 'vorlage' ? 'Wird geprüft.' : v.satz || 'Die Datei bekommst du von Claude. Sie bleibt auf deinem Server.'; $('uvknopf').disabled = !!laeuft(); } };
  /* Beim Einspielen ist die Seite kurz weg. Dann still weiterfragen und danach einmal neu laden */
  const warten = () => { clearTimeout(uhr); uhr = setTimeout(async () => { if (!da()) return; try { const r = await fetch('/api/updates'); if (r.ok){ const n = (await r.json()).updates; if (n) U = n; if (wollte && !laeuft()){ const t = U.teile.find(t => t.id === 'ole'); if (t && t.nummer !== wollte) return location.reload(); wollte = null; } if (!laeuft()){ fertig.splice(0).forEach(gut => gut(true)); } male(); } } catch {} if (laeuft()) warten(); }, 2500); };
  let fertig = [];
  const befehl = async (was, w) => { if (w.teil === 'ole') wollte = U.teile.find(t => t.id === 'ole')?.nummer || null; const n = (await post('updates-' + was, w)).updates; if (n) U = n; male(); if (!laeuft()) return true; warten(); return was !== 'holen' || new Promise(gut => fertig.push(gut)); };
  male(); if (laeuft()){ wollte = U.teile.find(t => t.id === 'ole' && los(t))?.nummer || null; warten(); }
  const wahl = $('uvorlage').querySelector('input'); $('uvknopf').onclick = () => wahl.click(); wahl.onchange = () => { const d = wahl.files[0]; wahl.value = ''; if (d) mach(null, async () => { const n = (await rufe('PUT', '/api/updates-vorlage', d)).updates; if (n) U = n; male(); warten(); }); };
  $('uauto').onclick = () => mach($('uauto'), () => befehl('auto', {an:!U.auto})); $('usehen').onclick = () => mach(null, () => befehl('suchen', {})); Gnista.halten($('uzurueck'), () => mach(null, () => befehl('zurueck', {teil:'ole'})));
}

/* Wege und Rahmen */
function rahmen(){
  $('name').textContent = S.name; const l = LINK[UB ? 'smedja' : 'valv']; $('drueben').textContent = ANDERER; $('drueben').hidden = !l; if (l) $('drueben').href = l; $('heim').href = '#' + BEREICHE[0][0]; document.title = S.name;
}
function zeig(bleib){
  faellig = false;
  let h = decodeURIComponent(location.hash.slice(1)); const davor = ort;
  /* Früher waren Tabellen, Leute und Dateien eigene Seiten. Alte Lesezeichen landen beim passenden Reiter */
  if (UB && INHALT[h]){ const p = pr(S.db.p) || S.projekte[0]; h = p ? seite(p.id, h) : BEREICHE[0][0]; history.replaceState(null, '', '#' + h); }
  /* Die Tabellen kommen jetzt gleich, und „Technik“ heißt „Einstellungen“ */
  if (UB && /^d-.*\/(tabellen|technik)$/.test(h)){ h = h.replace(/\/tabellen$/, '').replace(/technik$/, 'einstellungen'); history.replaceState(null, '', '#' + h); }
  const neu = h !== ort; ort = h; main.gStand = main.gLog = null; main.onclick = null; if (S.auftakt === undefined) S.auftakt = gesehen() ? -1 : 0;
  if (S.auftakt >= 0) return auftakt(); document.body.classList.remove('auftakt');
  const [wer, unterteil] = h.split('/'), teil = REITER.some(x => x[0] === unterteil) ? unterteil : '', eins = wer.startsWith(UB ? 'd-' : 'p-') && pr(wer.slice(2)), s = !UB && h.startsWith('stand-') && st(h.slice(6)), heim = BEREICHE[0][0], b = !eins && !s && BEREICHE.some(x => x[0] === h) ? h : heim; if (b === heim && !eins && !s) ort = heim;
  const selbe = neu && eins && davor.split('/')[0] === wer;
  $('nav').innerHTML = BEREICHE.map(([i, t, d]) => '<a href="#' + i + '"' + (i === b ? ' aria-current="page"' : '') + '>' + ICON(d) + t + '</a>').join('');
  if (eins) (UB ? eineDatenbank : projekt)(eins, teil); else if (s) standSeite(s); else ({projekte, adressen, logs, datenbanken, sicherungen, einstellungen})[b]();
  main.querySelectorAll('.rolle').forEach(r => { const a = r.querySelector('[aria-pressed=true]'); if (a) r.scrollLeft = a.offsetLeft - r.offsetLeft - 40; });
  /* Von Reiter zu Reiter bleibt der Kopf ruhig stehen */
  if (selbe) $('haupt').querySelector('[aria-selected=true]').focus({preventScroll:true});
  else if (neu && bleib !== true){ scrollTo(0, 0); einblenden(); if (ort && bleib) main.focus({preventScroll:true}); }
  if (danach){ const f = danach; danach = null; f(); }
}
async function los(){
  S = {putzt:true, db:{p:'', reiter:0, tabelle:'', suche:'', sql:'', antwort:null}, logs:{p:''}, entwurf:{name:'', db:false}, name:UB ? 'Valv' : OLE};
  try { nimm(await rufe('GET', '/api/stand')); } catch (e){ buehne({titel:'Gleich <b>wieder da.</b>', unter:esc(e.message) + ' Ich probiere es alle paar Sekunden von selbst.'}); return setTimeout(los, 3000); }
  rahmen(); zeig();
  addEventListener('hashchange', () => { if (S.auftakt >= 0){ merken(); S.auftakt = -1; } zeig(); }); addEventListener('visibilitychange', () => { if (!document.hidden) nachsehen(); });
  if (themaJetzt() === 'geraet') Gnista.thema('geraet'); netzBinden(); nachsehen();
}
los();
}
