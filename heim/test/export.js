// xvfb-run electron heim/test/export.js : füllt die Windows-App mit 13 Entwürfen und zwei Bildern und drückt dort „Alles exportieren“
const { app, BrowserWindow, dialog } = require('electron'), fs = require('fs'), path = require('path'), os = require('os'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'gnista-ex-')), warte = ms => new Promise(r => setTimeout(r, ms));
app.setAppPath(path.join(__dirname, '..', '..')); app.setPath('userData', T); dialog.showSaveDialog = async () => ({ canceled: false, filePath: process.env.ZIEL });
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
app.on('ready', () => setTimeout(async () => { try {
  const js = x => BrowserWindow.getAllWindows().find(w => /index\.html/.test(w.webContents.getURL())).webContents.executeJavaScript(x);
  await js(`(async()=>{for(const id of ['b1','b2']){const b={id,name:id,w:1,h:1,voll:'${PNG}',klein:'${PNG}'};BILD.set(id,b);await bildSichern(b)}for(let i=0;i<13;i++)D.builds.unshift({id:'lzbild'+String(i).padStart(2,'0'),nr:1,name:'Entwurf '+i,ask:'Auftrag '+i,html:'<!DOCTYPE html><html><head></head><body><h1>E'+i+'</h1>'+(i<2?'<img src="bild-1.webp" width="50" height="50">':'')+'</body></html>',bilder:i<2?['b'+(i+1)]:[],old:[{html:'<p>alt'}],alts:[],issues:[]});})()`);
  await js(`$('exp').click()`); for (let i = 0; i < 50 && !fs.existsSync(process.env.ZIEL); i++) await warte(100); await warte(300);
} finally { app.exit(fs.existsSync(process.env.ZIEL) ? 0 : 1); } }, 2500)); require('../../main');
