// Turbo: baut über die Claude-API im schnellen Modus und bezahlt mit API-Guthaben. Kennt Electron nicht: Ablage und fetch werden hereingereicht.
// Regel: Geht ein Schritt nicht schnell (Guthaben leer, Grenze erreicht, Störung), macht ihn das normale Claude Code ohne Guthaben.
const { SYSTEM } = require('./engine');
// Opus 5.6 hat über die Claude-API keinen schnellen Modus, Opus 5.5 schon (Stand Dezember 2026).
const MODELL = 'claude-opus-5-5';
const PREIS = { fast: [8, 40], standard: [4, 20] }; // Dollar je Million Tokens, rein und raus
const NORMAL = { 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10] }; // nur fürs Messen: normales Tempo
const GRENZEN = [25, 50, 100], STILL = 4 * 60 * 1000, ANLAUF = 90 * 1000; // so lange darf die API schweigen: mitten in der Antwort, und bis sie überhaupt anfängt
const kosten = (rein, raus, tempo, modell) => { const p = NORMAL[modell] || PREIS[tempo] || PREIS.fast; return (rein * p[0] + raus * p[1]) / 1e6; };

// art „aus“: für den Rest dieses Baus nicht noch einmal probieren
function deuten(A, e) {
  const t = String((e && e.message) || '');
  if (e instanceof A.AuthenticationError) return { aus: true, text: 'Anthropic kennt diesen Schlüssel nicht mehr oder er wurde gelöscht.' };
  if (/credit balance|billing|purchase credits|usage limits?\b/i.test(t)) return { aus: true, text: 'Das API-Guthaben ist aufgebraucht, abgelaufen oder gesperrt.' };
  if (e instanceof A.PermissionDeniedError || e instanceof A.NotFoundError || (e instanceof A.BadRequestError && /speed|fast/i.test(t))) return { aus: true, text: 'Der schnelle Modus ist für dieses API-Konto nicht freigeschaltet.' };
  if (e instanceof A.RateLimitError) return { text: 'Der schnelle Modus ist gerade ausgelastet oder für dieses Konto noch nicht frei.' };
  if (e instanceof A.APIConnectionError) return { aus: true, text: 'Anthropic ist gerade nicht erreichbar.' };
  return { text: 'Die Claude-API meldet einen Fehler' + (e && e.status ? ' (' + e.status + ')' : '') + '.' };
}

// laden() liefert { key, summe, grenze } oder null, sichern(x) legt es verschlüsselt ab, sichern(null) löscht es
function createTurbo({ laden: lesen, sichern, fetch, still = STILL, anlauf = ANLAUF }) {
  // Ein beschädigter Stand darf die Grenze nicht aushebeln
  const laden = () => { const s = lesen(); return s && Object.assign(s, { summe: Math.max(0, Number(s.summe) || 0), grenze: GRENZEN.includes(s.grenze) ? s.grenze : 100 }); };
  let offen = 0; // ausgegeben, aber noch nicht gespeichert (Platte voll, Datei gesperrt)
  const sdk = () => require('@anthropic-ai/sdk');
  // Alles ausdrücklich gesetzt: Umgebungsvariablen dürfen weder Adresse noch Anmeldung ändern, nichts wird protokolliert,
  // und keine Weiterleitung darf den Schlüssel an eine andere Adresse mitnehmen
  const client = key => new (sdk().Anthropic)({ apiKey: key, authToken: null, baseURL: 'https://api.anthropic.com', logLevel: 'off', maxRetries: 2, timeout: 10 * 60 * 1000, fetchOptions: { redirect: 'error' }, ...(fetch ? { fetch } : {}) });
  const buchen = usd => { offen += usd; const s = laden(); if (!s || !(offen > 0)) return; try { sichern(Object.assign(s, { summe: s.summe + offen })); offen = 0; } catch (e) {} };
  let laufen = 0; // Schritte, die gerade schreiben: Jeder zählt vorab mit einem Dollar, damit gleichzeitige Entwürfe die Grenze nicht gemeinsam überrennen
  const voll = s => s.summe + offen + laufen >= s.grenze;
  const sicher = f => async x => { try { return await f(x); } catch (e) { return { error: e && e.klar ? e.message : deuten(sdk(), e).text }; } };
  const fehler = t => Object.assign(new Error(t), { klar: true });

  // Eine Anfrage im schnellen Modus. Bucht auch Abgebrochenes, denn Geschriebenes kostet.
  async function schnell(key, o, signal, normal) {
    const modell = normal ? o.model : MODELL; if (normal && !NORMAL[modell]) throw fehler('Für dieses Modell ist kein Preis hinterlegt.');
    let text = '', rein = 0, raus = 0, tempo = 'fast', wache, tot = false, ende = ''; laufen++;
    const ac = new AbortController(), ab = () => ac.abort(); if (signal.aborted) ab(); signal.addEventListener('abort', ab);
    const lebt = ms => { clearTimeout(wache); wache = setTimeout(() => { tot = true; ab(); }, ms); }; lebt(Math.min(anlauf, still));
    const zahl = u => { if (!u) return; rein = Math.max(rein, (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0)); raus = Math.max(raus, u.output_tokens || 0); if (u.speed) tempo = u.speed; };
    try {
      const stream = client(key).messages.stream({
        model: modell, ...(normal ? {} : { speed: 'fast' }), max_tokens: 64000, system: SYSTEM,
        thinking: { type: 'adaptive', display: 'summarized' }, output_config: { effort: o.effort || 'medium' },
        messages: [{ role: 'user', content: [{ type: 'text', text: o.input }].concat(...(o.images || []).map(p => [{ type: 'text', text: p.label }, { type: 'image', source: { type: 'base64', media_type: p.type || 'image/jpeg', data: p.data } }])) }]
      }, { signal: ac.signal });
      for await (const ev of stream) {
        lebt(still);
        if (ev.type === 'message_start') zahl(ev.message.usage);
        else if (ev.type === 'message_delta') { zahl(ev.usage); ende = ev.delta.stop_reason || ende; if (ev.delta.stop_reason === 'refusal') throw fehler('Claude hat diesen Schritt abgelehnt.'); }
        if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') { text += ev.delta.text; o.onText && o.onText(text); }
        else if (!text && o.onThink) o.onThink();
      }
      if (ende === 'max_tokens') throw fehler('Die Antwort war zu lang und wurde abgeschnitten.');
      if (!ende) throw fehler('Die Verbindung zur Claude-API ist mitten in der Antwort abgerissen.'); // Halbes nie als fertig ausgeben
      if (!text) throw fehler('Die Claude-API hat nichts geantwortet.');
      return { text };
    } catch (e) { if (tot) throw fehler('Die Claude-API hat zu lange nichts gemeldet.'); throw e; }
    finally { laufen--; clearTimeout(wache); signal.removeEventListener('abort', ab); const usd = kosten(rein, Math.max(raus, ende ? 0 : Math.ceil(text.length / 3)), tempo, modell); buchen(usd); if (o.onKosten) o.onKosten(usd, { modell, rein, raus, tempo, usd }); }
  }

  // Für einen Bau: liefert start(o) mit derselben Form wie runClaude, also { promise, kill }.
  // ersatz(o) startet das normale Claude Code. melden({ usd, grund, schritt }) sagt, was der Bau bisher kostet und ob Turbo ausfiel.
  // normal: true nimmt das Modell des Ablaufs in normalem Tempo, nur für test/messen.js.
  function bau({ ersatz, melden = () => {}, normal: langsam = false }) {
    let usd = 0, aus = false, grund = '';
    const start = o => {
      const ac = new AbortController(); let anders = null;
      const normal = () => { melden({ usd, grund }); anders = ersatz(o); return anders.promise; };
      const ablauf = o.frist && setTimeout(() => { ac.abort(); if (anders) anders.kill(); }, o.frist);
      const promise = (async () => {
        const s = laden();
        if (!aus && !(s && s.key)) { aus = true; grund = 'Es ist kein API-Schlüssel gespeichert.'; }
        if (!aus && voll(s)) { aus = true; grund = 'Deine Turbo-Grenze von ' + s.grenze + ' $ ist ' + (s.summe + offen < s.grenze ? 'fast ' : '') + 'erreicht.'; }
        if (aus) return normal();
        try {
          if (o.onModel) o.onModel(langsam ? o.model : MODELL);
          return await schnell(s.key, Object.assign({}, o, { onKosten: (x, schritt) => { usd += x; melden({ usd, grund, schritt }); } }), ac.signal, langsam);
        } catch (e) {
          if (ac.signal.aborted) return { error: 'Abgebrochen.', aborted: true };
          const d = e && e.klar ? { text: e.message } : deuten(sdk(), e); grund = d.text; if (d.aus) aus = true;
          return await normal();
        }
      })().finally(() => clearTimeout(ablauf));
      return { promise, kill: () => { ac.abort(); if (anders) anders.kill(); } };
    };
    return { start, kosten: () => usd, grund: () => grund };
  }

  return {
    bau,
    status: () => { const s = laden() || {}; return { verbunden: !!s.key, summe: (s.summe || 0) + offen, grenze: s.grenze || 100, grenzen: GRENZEN }; },
    // Eine winzige echte Anfrage: zeigt sofort, ob Schlüssel, Guthaben und schneller Modus gehen. Kostet weit unter einem Cent.
    verbinden: sicher(async key => {
      // Mitkopiertes (Leerzeichen, Umbrüche, Anführungszeichen, „NAME=“) weg. Ob der Schlüssel gilt, entscheidet Anthropic, nicht die Form.
      const roh = String(key || '').replace(/[\s\u200b-\u200d\ufeff"'`„“”‚‘’]/g, ''); key = (roh.match(/sk-ant-[\w.~+\/=-]+/) || [''])[0];
      if (/^sk-ant-admin/.test(key)) throw fehler('Das ist ein Admin-Schlüssel. Erstell bitte einen normalen API-Schlüssel.');
      if (key.length < 20) throw fehler('In dem Feld steckt kein ganzer Schlüssel: Er muss „sk-ant-“ enthalten, eingefügt sind ' + roh.length + ' Zeichen. Anthropic zeigt ihn nur einmal direkt nach dem Erstellen. Leg im Zweifel einen neuen an und kopier ihn dort.');
      const r = await client(key).messages.create({ model: MODELL, speed: 'fast', max_tokens: 16, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Hallo' }] }, { timeout: 30000, maxRetries: 0 });
      if (r.usage.speed !== 'fast') throw fehler('Der schnelle Modus ist für dieses API-Konto nicht freigeschaltet.');
      const alt = laden() || {};
      sichern({ key, summe: (alt.summe || 0) + kosten(r.usage.input_tokens, r.usage.output_tokens, 'fast'), grenze: alt.grenze || 100 }); return {};
    }),
    // Die bisherigen Ausgaben bleiben gemerkt, sonst wäre die Grenze mit Trennen umgangen
    trennen: sicher(async () => { const s = laden(); sichern(s && s.summe ? { summe: s.summe, grenze: s.grenze } : null); return {}; }),
    grenze: sicher(async n => { n = Number(n); const s = laden(); if (!s || !GRENZEN.includes(n)) throw fehler('Diese Grenze gibt es nicht.'); sichern(Object.assign(s, { grenze: n })); return {}; })
  };
}
module.exports = { createTurbo, kosten, MODELL };
