const doc = (css, body, js) => `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--bg:#fff;--ink:#1b1b1d}html[data-theme="dark"]{--bg:#111;--ink:#eee}body{margin:0;padding:20px;background:var(--bg);color:var(--ink);font:16px system-ui}button{min-height:44px;padding:0 16px}${css}</style></head><body>${body}<script>${js || ''}</script></body></html>`;
exports.gut = doc('', '<header><h1>Lagerliste der Werkstatt</h1></header><button id="b" aria-pressed="false">Nur knappe Teile</button><button id="m">Dialog öffnen</button><p id="u">0</p><ul id="l"><li>Bremsbelag, 4 Stück</li><li>Ölfilter, 21 Stück</li></ul><dialog id="d"><p>Neues Teil anlegen</p><button id="z">Schließen</button></dialog>',
 'b.onclick=()=>{const o=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",o);l.children[1].hidden=o};m.onclick=()=>d.showModal();z.onclick=()=>d.close();setInterval(()=>u.textContent=Date.now(),100)');
exports.schlecht = doc('.w{width:1900px}.g{color:#aaa}.k{font-size:9px}html[data-theme="dark"] .q{color:#222}.t{height:18px;min-height:0;padding:0}',
 '<h1 class="w">Viel zu breit</h1><p class="g">Grauer Text auf Weiß</p><p class="q">Im Dunkeln unsichtbar</p><p class="k">Winzige Schrift</p><button class="t">Speichern</button><button>Export</button><button>Teilen</button><a href="https://example.com/x">Weg hier</a><img src="https://example.com/a.png" alt="">',
 'document.querySelector("#fehlt").onclick=1');
exports.haengt = doc('', '<h1>Diese Seite hängt beim Klicken fest</h1><button onclick="while(true){}">Los</button>');
// Baut nach jedem Klick alle Knöpfe neu auf
exports.neubau = doc('', '<h1>Teile der Werkstatt filtern</h1><div id="x"></div><p id="y"></p>',
 'let w=0;function b(){x.replaceChildren(...["Bremse","Kette","Licht","Reifen","Sattel"].map((t,i)=>{const e=document.createElement("button");e.textContent=t;e.setAttribute("aria-pressed",i===w);e.onclick=()=>{w=i;b()};return e}));y.textContent="Auswahl "+w}b()');
exports.dicht = doc('p{font-size:12px}', '<h1>Kleingedrucktes</h1><p>' + 'Dieser Absatz ist viel zu klein gesetzt und soll auffallen. '.repeat(6) + '</p>');
// Schildchen liegt halb auf der Überschrift, zwei Achsentexte stoßen ineinander
exports.ueberlappt = doc('.r{position:relative;height:40px}.r span{position:absolute;left:0}.r span+span{left:22px}.m{position:absolute;left:60px;top:38px;background:#b00;color:#fff;padding:4px 12px}', '<div style="position:relative"><h1>Dienstag, 29. Dezember</h1><b class="m">60 Min hier anstecken</b></div><div class="r"><span>18:00</span><span>18:30</span></div>');
// Absenden wirft erst mit ausgefüllten Pflichtfeldern einen Fehler
exports.formular = doc('', '<h1>Termin im Salon buchen</h1><form id="f"><label>Name <input id="n" required></label><label>Handy <input id="t" type="tel" required></label><button>Buchen</button></form>', 'f.onsubmit=e=>{e.preventDefault();fehltHier.x=1}');
// Handy: alles auf die halbe Breite gequetscht, Text läuft aus den Kästen
exports.gequetscht = doc('.x{display:grid;grid-template-columns:170px 1fr;padding:0}.k{border:2px solid #222;padding:14px 8px;margin:6px 0;white-space:nowrap}', '<h1>Wo am Dach</h1><div class="x"><div>' + ['Steildach neu eindecken lassen','Flachdach abdichten lassen','Dachfenster einbauen','Sturmschaden Ziegel verrutscht','Rinne reinigen','Kamin prüfen','Wartung','Abnahme'].map(t => '<div class="k">' + t + '</div>').join('') + '</div></div>');
exports.halb = exports.gequetscht.replace(/ (neu eindecken|abdichten) lassen| Ziegel verrutscht| einbauen/g, '');
// Stellt sich beim Laden selbst auf Hell
exports.stur = doc('', '<h1>Haushaltsbuch für zwei Personen</h1><p>Dezember gesamt</p>', 'document.documentElement.dataset.theme="light"');
// Spielfeld ohne Knöpfe, ein Feld wirft einen Fehler
exports.feld = doc('svg rect{cursor:pointer}', '<h1>Spielfeld für zwei Personen</h1><svg width="300" height="300">' + [0,1,2,3,4,5,6,7,8].map(i => '<rect x="' + i%3*100 + '" y="' + (i/3|0)*100 + '" width="96" height="96" fill="#8ac"/>').join('') + '</svg>', 'document.querySelectorAll("rect").forEach((r,i)=>r.addEventListener("pointerdown",()=>{if(i===4)feldFehlt.x=1;r.setAttribute("fill","#c55")}))');

// Schritte rücken wie eine Treppe ein, die zweite Liste steht richtig, unten liegt noch viel Seite
exports.treppe = doc('li{margin-bottom:24px}.x li:nth-child(2){margin-left:32px}.x li:nth-child(3){margin-left:64px}.x li:nth-child(4){margin-left:96px}', '<h1 style="font-size:30px">Ich baue Software für kleine Betriebe</h1><h2 style="font-size:34px">Ablauf</h2><ol class="x" style="list-style:none"><li>Gespräch über die Liste</li><li>Fester Preis vorab</li><li>Erste nutzbare Version</li><li>Betreuung danach</li></ol><ul style="margin-top:1600px"><li>Eins von drei</li><li>Zwei von drei</li><li>Drei von drei</li></ul><p style="margin-top:900px">Ende der Seite</p>');
