// Bauten auf dem Server. Ein Bau gehört dem Server, nicht dem Browser: Er läuft weiter, wenn das Handy weg ist, und legt sein Ergebnis selbst in den Verlauf.
// Es läuft immer nur einer. Weitere warten und sagen das auch.
const { VOLL } = require('./speicher'), { schreiben, lesen } = require('./ablage'), fs = require('fs'), path = require('path');
// Nummern der Fassungen, dieselbe Regel wie in index.html (nummern, stand): Oberfläche und Server müssen denselben Eintrag schreiben
const FASSUNGEN = 10, nummern = b => { const l = [b].concat(b.old || []); if (!l.every(x => x.n > 0)) l.forEach((x, i) => { x.n = l.length - i; }); return b; }, fassung = b => ({ html: b.html, checks: b.checks, issues: b.issues, n: b.n, was: b.was, am: b.am, sek: b.sek, zettel: b.zettel });
const KENN = /^[a-z0-9]{4,40}$/i, NACH = 60 * 60e3;

function createLaeufe({ ordner, verlauf, bauen, speicher, an = () => {}, melden = () => {}, grenzen = { claude: 600, pruefen: 1000, not: 250 } }) {
  const alle = new Map(), RET = path.join(ordner, 'rettung.json'); let kette = Promise.resolve();
  const neueId = () => { let t = Date.now(); while (verlauf.hat(t.toString(36)) || [...alle.values()].some(l => l.rettung && l.rettung.id === t.toString(36))) t++; return t.toString(36); };
  const alsEintrag = r => { const [erster, ...rest] = r.entwuerfe; return Object.assign({ id: r.id, art: r.art, stil: r.stil, bilder: r.bilder, ask: r.ask, alts: rest.map(x => Object.assign({ issues: [] }, x)), issues: [] }, erster); };
  const retten = l => { const r = l.rettung; l.rettung = null; try { if (r && r.entwuerfe.length) { verlauf.sichern(alsEintrag(r)); return true; } } catch (e) { console.error('Rettung: ' + e.message); } finally { fs.rmSync(RET, { force: true }); } return false; };
  // Der Dienst ist mitten im Bau ausgegangen: Was fertig war, kommt in den Verlauf
  { const r = lesen(RET); if (r && r.entwuerfe && r.entwuerfe.length && !verlauf.hat(r.id)) try { verlauf.sichern(alsEintrag(r)); } catch (e) {} fs.rmSync(RET, { force: true }); }

  // Jedes Ereignis bekommt eine Nummer. Zum Wiederansehen reicht je Entwurf der letzte Stand, nicht jeder Zwischenschritt
  function ereignis(l, m) {
    const { shot, shotKind, ...x } = m, nr = ++l.nr;
    if (x.stage === 'progress') {
      const letzte = l.log.length - 1; let alt = null; for (let i = letzte; i >= 0 && l.log[i].m.stage === 'progress'; i--) if (l.log[i].m.nr === x.nr) { alt = l.log[i]; break; }
      if (x.part) l.log.forEach(e => { if (e !== alt && e.m.stage === 'progress' && e.m.nr === x.nr) delete e.m.part; });
      if (alt) { Object.assign(alt.m, x); alt.nr = nr; } else l.log.push({ nr, m: Object.assign({}, x) });
      if (l.rettung && x.state === 'wird geprüft' && x.part) { l.rettung.entwuerfe.push({ nr: x.nr, name: l.namen[x.nr] || 'Entwurf ' + x.nr, html: x.part }); schreiben(RET, JSON.stringify(l.rettung)); }
    } else {
      if (/^(model|turbo|warten|puls)$/.test(x.stage)) l.log = l.log.filter(e => e.m.stage !== x.stage); l.log.push({ nr, m: x });
      if (x.stage === 'draft') { (x.drafts || []).forEach(d => { l.namen[d.nr] = d.name; }); if (l.rettung) Object.assign(l.rettung, { art: x.art, stil: x.stil }); }
      if (x.stage === 'fotos') { x.bilder.forEach(b => { l.bilder.push(b.id); if (l.merken) try { verlauf.bildSichern(b); } catch (e) {} }); if (l.rettung) l.rettung.bilder = l.bilder.slice(); }
    }
    melden(l.id, nr, x);
  }
  const kurz = l => ({ id: l.id, kind: l.kind, ask: l.ask, titel: l.titel, ziel: l.ziel, ids: l.ids, device: l.device, seit: Date.now() - l.von });

  function starten(id, kind, opts) {
    if (!KENN.test(String(id)) || !/^(build|edit)$/.test(kind) || !opts || typeof opts !== 'object') throw Object.assign(new Error('Ungültiger Auftrag.'), { klar: true, status: 400 });
    if (alle.has(id)) return; // derselbe Auftrag noch einmal, nach einer kurzen Störung im WLAN
    if ([...alle.values()].filter(l => !l.fertig).length >= 10) throw Object.assign(new Error('Es warten schon zehn Bauten. Lass erst einen davon fertig werden.'), { klar: true, status: 429 });
    const ids = (Array.isArray(opts.ids) ? opts.ids : []).map(String).slice(0, 40), merken = (verlauf.einstellungen().set || {}).hist !== false, titel = opts.titel ? String(opts.titel).slice(0, 300) : undefined;
    const alt = kind === 'edit' && verlauf.hat(opts.ziel) ? verlauf.holen(opts.ziel).eintrag : null;
    if (alt && alt.html !== opts.html) throw Object.assign(new Error('Dieser Entwurf wurde auf einem anderen Gerät geändert. Öffne ihn noch mal und schick den Wunsch erneut.'), { klar: true, status: 409 });
    const l = { id, kind, ask: String((kind === 'edit' ? titel || opts.wish : opts.ask) || ''), titel, ziel: kind === 'edit' ? String(opts.ziel || '') : undefined, ids, bilder: ids.slice(), device: opts.device, von: Date.now(), nr: 0, log: [], namen: {}, merken, ac: new AbortController(), kinder: new Set(), genug: false, gesagt: [], fertig: null, rettung: null };
    if (kind === 'build' && merken) l.rettung = { id: neueId(), ask: l.ask, bilder: ids.slice(), entwuerfe: [] };
    alle.set(id, l); an(kurz(l));
    const wartet = [...alle.values()].some(x => x !== l && !x.fertig); if (wartet) ereignis(l, { stage: 'warten', grund: 'schlange' });
    kette = kette.then(async () => {
      if (l.ac.signal.aborted) return beenden(l, { error: 'Abgebrochen.', aborted: true }); if (wartet) ereignis(l, { stage: 'warten', grund: '' });
      let voll = false; const aus = speicher.wache(grenzen.not, () => { voll = true; abbrechen(id); }), meldung = w => ereignis(l, { stage: 'warten', grund: w ? 'speicher' : '' });
      try {
        const r = await bauen({ kind, opts, signal: l.ac.signal, genug: () => l.genug, antworten: () => l.gesagt, kinder: l.kinder, emit: m => ereignis(l, m), platz: was => speicher.genug(grenzen[was], l.ac.signal, meldung) });
        if (l.ac.signal.aborted) throw { message: 'Abgebrochen.', aborted: true };
        beenden(l, ablegen(l, r, opts, alt));
      } catch (e) {
        const abbruch = !voll && l.ac.signal.aborted, da = retten(l), t = voll ? VOLL : abbruch ? 'Abgebrochen.' : (e && e.message) || 'Das hat nicht geklappt.'; if (!abbruch && !(e && typeof e.message === 'string')) console.error('Bau:', e);
        beenden(l, { error: t + (da ? ' Die fertigen Entwürfe liegen unter „Meine Projekte“.' : ''), aborted: abbruch });
      } finally { aus(); l.ac.abort(); l.kinder.forEach(k => k.kill()); }
    }).catch(e => { console.error('Bau:', e); beenden(l, { error: 'Das hat nicht geklappt.' }); });
  }
  // Das Ergebnis genauso in den Verlauf legen, wie es die Oberfläche tut (run in index.html)
  function ablegen(l, r, opts, alt) {
    if (r.turbo) r.best.turbo = r.turbo.usd;
    if (l.kind === 'edit') {
      const z = alt || { id: l.ziel, ask: String(opts.ask || l.ask), nr: opts.nr, art: opts.art, html: opts.html, alts: [], issues: opts.offen }; Object.assign(r, { am: Date.now(), sek: Math.round((Date.now() - l.von) / 1000) }); if (!l.merken && !alt) return r; nummern(z); (z.alts || []).forEach(nummern);
      const e = Object.assign({}, z, { bilder: l.bilder, old: [fassung(z)].concat(z.old || []).slice(0, FASSUNGEN), n: 1 + Math.max(...[z].concat(z.old || []).map(x => x.n)), was: String(opts.titel || opts.wish), am: r.am, sek: r.sek, html: r.best.html, checks: r.best.checks, issues: r.best.issues, zettel: r.best.zettel, turbo: (z.turbo || 0) + (r.best.turbo || 0), conv: null, example: false });
      try { Object.assign(r, { ziel: e.id }, verlauf.sichern(e)); } catch (x) { console.error('Verlauf: ' + x.message); } return r;
    }
    const id = l.rettung ? l.rettung.id : neueId(); l.rettung = null; fs.rmSync(RET, { force: true }); if (!l.merken) return Object.assign(r, { id });
    try { (r.others || []).forEach(nummern); Object.assign(r, { id }, verlauf.sichern(Object.assign({ id, n: 1, geraet: l.device, verstanden: r.verstanden, art: r.art, vorgefuehrt: r.vorgefuehrt, weiter: r.weiter, nachgefragt: r.nachgefragt, zeiten: r.zeiten, stil: r.stil, altseite: r.altseite, bilder: l.bilder, ask: l.ask, alts: r.others }, r.best))); } catch (x) { console.error('Verlauf: ' + x.message); Object.assign(r, { id }); }
    return r;
  }
  function beenden(l, r) { if (l.fertig) return; l.fertig = r; l.log = []; melden(l.id, ++l.nr, null, r, kurz(l)); setTimeout(() => alle.delete(l.id), NACH).unref(); }
  function abbrechen(id) { const l = alle.get(id); if (!l || l.fertig) return; l.ac.abort(); l.kinder.forEach(k => k.kill()); }
  return {
    starten, abbrechen, genug: id => { const l = alle.get(id); if (l && !l.fertig) { l.genug = true; l.kinder.forEach(k => k.kill()); } },
    // Rückfrage beantwortet. Steht auch im Ablauf, damit sie beim Wiederansehen nicht noch einmal kommt
    antwort: (id, a) => { const l = alle.get(id); if (l && !l.fertig && l.gesagt.length < 2) { l.gesagt.push(a); ereignis(l, { stage: 'beantwortet', frage: a.frage }); } },
    // Was seit Ereignis nr passiert ist. null: Diesen Bau kennt der Server nicht (mehr)
    folgen: (id, nr) => { const l = alle.get(id); return l ? { log: l.log.filter(e => e.nr > nr), fertig: l.fertig, nr: l.nr } : null; },
    laufend: () => [...alle.values()].filter(l => !l.fertig).map(kurz), alleAbbrechen: () => { for (const [id, l] of alle) { if (!l.fertig) { abbrechen(id); retten(l); } } }
  };
}
module.exports = { createLaeufe };
