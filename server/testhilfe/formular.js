// electron server/testhilfe/formular.js <seite.html> – füllt das Kontaktformular einer gebauten Seite aus: einmal ohne Server (Vorschau), einmal mit. Die Mail geht nur an einen Test-Mailserver.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), nodemailer = require('nodemailer');
const { createServer } = require('../server'), mailserver = require('./mail');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP *.localhost 127.0.0.1'); app.on('window-all-closed', () => {});
const FUELLEN = `(async()=>{const f=document.querySelector('form[data-kontakt]');if(!f)return{fehler:'kein <form data-kontakt>'};const seh=()=>[...document.querySelectorAll('[role=status]')].map(e=>e.innerText.trim()).filter(Boolean).join(' | ');
f.querySelector('input,textarea,select').focus();const ev=e=>{e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};const gr=new Set();
for(const e of f.elements){if(e.name==='gnista_leer')continue;if(e.tagName==='SELECT'){const o=[...e.options].find(o=>o.value&&!o.disabled);if(o)e.value=o.value;ev(e)}else if(e.type==='radio'){if(!gr.has(e.name)){gr.add(e.name);e.click()}}else if(e.type==='checkbox'){if(!e.checked)e.click()}else if(/^(INPUT|TEXTAREA)$/.test(e.tagName)&&!/submit|button|hidden/.test(e.type)){e.value=e.type==='email'?'eva@kundin.example.de':e.type==='tel'?'0221 123456':e.type==='date'?'2027-03-01':e.type==='number'?'3':'Testtext Ä';ev(e)}}
const felder=[...f.elements].filter(e=>e.name!=='gnista_leer'&&/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)).map(e=>e.type+':'+(e.name||'OHNE NAME'));
f.querySelector('[type=submit],button:not([type=button])').click();await new Promise(r=>setTimeout(r,6000));return{felder,meldung:seh(),leer:[...f.elements].filter(e=>/^(INPUT|TEXTAREA)$/.test(e.tagName)&&!/radio|checkbox|submit|button/.test(e.type)&&e.name!=='gnista_leer').every(e=>!e.value)}})()`;
app.whenReady().then(async () => {
  const html = fs.readFileSync(path.resolve(process.argv[process.argv.length - 1]), 'utf8'), ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'gnista-')), m = await mailserver(), K = 'k'.repeat(40);
  const { server, ablage } = createServer({ ordner, basis: 'test.localhost', schluessel: K, transport: nodemailer.createTransport({ host: '127.0.0.1', port: m.port, ignoreTLS: true }), absender: 'formular@test.de' });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); ablage.ladeHoch('probe', html); ablage.aendere('probe', { empfaenger: 'chef@test.de', online: true });
  const roh = http.createServer((q, a) => a.end(html)); await new Promise(r => roh.listen(0, '127.0.0.1', r));
  const w = new BrowserWindow({ show: false, width: 1280, height: 900 }), fehler = []; w.webContents.on('console-message', e => { if (e.level === 'error') fehler.push(e.message); });
  const aus = {}; for (const [k, u] of [['vorschau', 'http://127.0.0.1:' + roh.address().port + '/'], ['server', 'http://probe.test.localhost:' + server.address().port + '/']]) { await w.loadURL(u); aus[k] = await w.webContents.executeJavaScript(FUELLEN); }
  const punkte = require('../pruefung').pruefeHtml(html).punkte.map(p => p.text), gut = m.mails.length === 1 && /nichts verschickt|Vorschau/i.test((aus.vorschau || {}).meldung || '') && aus.server.leer;
  console.log(JSON.stringify({ ergebnis: gut ? 'BESTANDEN' : 'FEHLER', ...aus, mails: m.mails.length, mail: m.mails[0] ? m.mails[0].roh.split('\n\n').slice(1).join('\n\n') : '', punkte, fehler }, null, 1));
  fs.rmSync(ordner, { recursive: true, force: true }); app.exit(gut ? 0 : 1);
}).catch(e => { console.error(e); app.exit(2); });
