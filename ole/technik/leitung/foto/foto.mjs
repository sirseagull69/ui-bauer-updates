/* node foto.mjs http://adresse [ruhig]: öffnet die Startseite zweimal und gibt beide Bilder als JSON aus. Nach anderthalb Minuten ist auf jeden Fall Schluss.
   Seiten mit viel Bewegung rechnen hier ohne Grafikkarte und kämen nie zur Ruhe. Darum bewegen sie sich erst gebremst und stehen dann still. Mit „ruhig“ fehlt auch die aufwendige Grafik (WebGL) */
import {spawn} from 'node:child_process';
import readline from 'node:readline';
const ENDE = setTimeout(() => raus('Die Seite kommt nicht zur Ruhe'), 90000), schlaf = ms => new Promise(g => setTimeout(g, ms));
const BREMSE = `(() => { const echt = window.requestAnimationFrame.bind(window), ab = Date.now();
  window.requestAnimationFrame = f => { const jetzt = Date.now(); return window.__still || jetzt - ab > 9000 ? 0 : setTimeout(() => window.__still || echt(f), 120 - jetzt%120); };
  window.cancelAnimationFrame = n => clearTimeout(n);
  ${process.argv[3] === 'ruhig' ? 'for (const C of [window.HTMLCanvasElement, window.OffscreenCanvas]) if (C){ const g = C.prototype.getContext; C.prototype.getContext = function(art, ...x){ return /webgl|webgpu/.test(art) ? null : g.call(this, art, ...x); }; }' : ''} })()`;
const k = spawn('chromium-headless-shell', ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-background-networking', '--disable-extensions', '--remote-debugging-port=0', '--user-data-dir=/tmp/profil', 'about:blank'], {stdio:['ignore', 'ignore', 'pipe']});
const raus = (fehler, gut) => { clearTimeout(ENDE); k.kill('SIGKILL'); if (fehler){ console.error(fehler); process.exit(1); } process.stdout.write(gut, () => process.exit(0)); };
k.on('error', e => raus(e.message));
try {
  const adresse = await new Promise((gut, schlecht) => { const l = []; readline.createInterface({input:k.stderr}).on('line', z => { l.push(z); const m = /listening on (ws:\S+)/.exec(z); if (m) gut(m[1]); }); k.on('close', () => schlecht(new Error('Browser startet nicht: ' + l.slice(-3).join(' ')))); });
  const w = new WebSocket(adresse), offen = new Map(), hoert = new Set(); let nr = 0; await new Promise((g, s) => { w.onopen = g; w.onerror = () => s(new Error('Browser antwortet nicht')); });
  w.onmessage = e => { const j = JSON.parse(e.data), o = offen.get(j.id); if (o){ offen.delete(j.id); j.error ? o[1](new Error(j.error.message)) : o[0](j.result); } else for (const h of hoert) h(j); };
  const ruf = (method, params = {}, sessionId) => new Promise((g, s) => { const id = ++nr; offen.set(id, [g, s]); w.send(JSON.stringify({id, method, params, sessionId})); });
  const bilder = {};
  for (const [art, width, height, mobile] of [['breit', 1280, 800, false], ['schmal', 390, 760, true]]){
    const {targetId} = await ruf('Target.createTarget', {url:'about:blank'}), {sessionId:s} = await ruf('Target.attachToTarget', {targetId, flatten:true});
    await ruf('Page.enable', {}, s); await ruf('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor:1, mobile}, s); await ruf('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion', value:'reduce'}]}, s); await ruf('Emulation.setLocaleOverride', {locale:'de-DE'}, s).catch(() => {});
    /* Ein offenes Fenster mit einer Frage würde die Seite anhalten */
    const fragen = j => { if (j.sessionId === s && j.method === 'Page.javascriptDialogOpening') ruf('Page.handleJavaScriptDialog', {accept:false}, s).catch(() => {}); }; hoert.add(fragen);
    await ruf('Page.addScriptToEvaluateOnNewDocument', {source:BREMSE}, s);
    const geladen = new Promise(g => hoert.add(j => { if (j.sessionId === s && j.method === 'Page.loadEventFired') g(); })), r = await ruf('Page.navigate', {url:process.argv[2]}, s); if (r.errorText) throw new Error(r.errorText);
    await Promise.race([geladen, schlaf(18000)]); await schlaf(1500); await Promise.race([ruf('Runtime.evaluate', {expression:'window.__still = true'}, s).catch(() => {}), schlaf(8000)]);
    bilder[art] = (await ruf('Page.captureScreenshot', {format:'jpeg', quality:82}, s)).data; await ruf('Target.closeTarget', {targetId});
  }
  raus(null, JSON.stringify(bilder));
} catch (e){ raus(e.message); }
