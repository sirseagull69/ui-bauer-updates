// Von Hand: Set SEITEN=<Ordner mit HTML>, dann electron test/fotoprobe.js. Zeigt, auf welche Art fotografierte Leinwände (2D, WebGL) auf dem Bild ankommen.
const {app,BrowserWindow,nativeImage}=require('electron'),fs=require('fs'),path=require('path'),D=process.env.SEITEN,Z=path.join(D,'fotos'+(process.env.OHNE_GPU?'-ohne-gpu':''));fs.mkdirSync(Z,{recursive:true});
if(process.env.OHNE_GPU)app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});const warte=ms=>new Promise(r=>setTimeout(r,ms)),lim=(p,ms)=>Promise.race([p,warte(ms).then(()=>{throw new Error('timeout')})]);
// Anteil der Bildpunkte in der Mitte, die sich vom rechten Nachbarn (8 px) deutlich unterscheiden: leerer Verlauf = fast 0
const detail=b=>{const im=nativeImage.createFromBuffer(b),{width:w,height:h}=im.getSize(),p=im.toBitmap();let n=0,m=0;for(let y=h*.3|0;y<h*.8;y+=2)for(let x=w*.15|0;x<w*.85-8;x+=2){const a=(y*w+x)*4,c=a+32;m++;if(Math.abs(p[a]-p[c])+Math.abs(p[a+1]-p[c+1])+Math.abs(p[a+2]-p[c+2])>24)n++}return Math.round(n/m*1000)/10};
const ARTEN={wieBuilder:{o:1,m:1,s:.8,w:300},langeWarten:{o:1,m:1,s:.8,w:3000},ohneSkala:{o:1,m:1,s:1,w:300},ohneClip:{o:1,m:1,w:300},ohneMasse:{o:1,m:0,w:300},capturePage:{o:1,m:1,w:300,c:1},ohneOffscreen:{o:0,m:1,s:.8,w:300}};
app.whenReady().then(async()=>{const S=fs.readdirSync(D).filter(f=>/\.html$/.test(f));console.log(JSON.stringify(app.getGPUFeatureStatus()));
 for(const f of S)for(const k in ARTEN){const v=ARTEN[k],w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{sandbox:true,offscreen:!!v.o,backgroundThrottling:false}}),c=w.webContents,err=[];let r='';
  try{c.on('console-message',(e)=>{const t=e&&e.message||'';if(/error|webgl|context/i.test(t))err.push(t.slice(0,120))});await c.loadURL('about:blank');c.debugger.attach('1.3');if(v.m)await c.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
   const t=Date.now();await lim(c.loadFile(path.join(D,f)),20000);const l=Date.now()-t;await warte(v.w);
   const innen=await lim(c.executeJavaScript(`[...document.querySelectorAll('canvas')].map(c=>{const k=document.createElement('canvas');k.width=64;k.height=40;const x=k.getContext('2d');x.drawImage(c,0,0,64,40);const d=x.getImageData(0,0,64,40).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>20)n++;return c.width+'x'+c.height+' '+c.clientWidth+'x'+c.clientHeight+' gefuellt '+Math.round(n/25.6)+'%'}).join(';')`),8000);
   const b=v.c?(await lim(c.capturePage(),8000)).toJPEG(80):Buffer.from((await lim(c.debugger.sendCommand('Page.captureScreenshot',Object.assign({format:'jpeg',quality:80},v.s?{clip:{x:0,y:0,width:1280,height:800,scale:v.s}}:{})),12000)).data,'base64');
   fs.writeFileSync(path.join(Z,f.replace('.html','')+'-'+k+'.jpg'),b);r='detail '+detail(b)+' laden '+l+'ms innen '+innen}catch(e){r='FEHLER '+e.message}
  console.log(f,k,r,err.slice(0,2).join(' | '));w.destroy()}
 app.exit(0)});
