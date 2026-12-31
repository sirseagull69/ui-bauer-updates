// Läuft nach dem Hauptskript von index.html: füllt den Bereich „Server“, „Zu Ole schicken“ und verbindet sich mit dem Server.
(() => {
  const { ruf, mitFehler, anfrage, verbinden, G, sag } = window.gnistaHeim, tag = t => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), zeit = t => new Date(t).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let oleDa = false;
  async function server() {
    let s; try { s = await ruf('server'); } catch (e) { $('srvClaude').textContent = 'Der Server antwortet nicht.'; return; } const c = s.claude, z = c.zuletzt, tage = c.laeuftAb ? Math.ceil((c.laeuftAb - Date.now()) / 864e5) : null;
    $('srvClaude').textContent = !c.da ? 'Nicht verbunden. Auf dem Server eingeben: ./heim.sh claude' : (z && z.ok === false ? 'Der Schlüssel wurde abgelehnt. ' : z && z.ok ? 'Verbunden, zuletzt geklappt am ' + zeit(z.am) + '. ' : 'Schlüssel hinterlegt, seit dem Start noch nicht benutzt. ') + (tage === null ? '' : tage > 0 ? 'Er läuft ' + (tage < 31 ? 'schon in ' + tage + (tage === 1 ? ' Tag' : ' Tagen') + ' ab' : 'etwa am ' + tag(c.laeuftAb) + ' ab') + '.' : 'Er ist abgelaufen.');
    $('srvPruef').textContent = (s.pruefer ? 'Bereit.' : 'Nicht erreichbar.') + ' Auf der Maschine sind ' + (s.frei / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' GB Speicher frei.';
    $('srvSich').textContent = s.sicherung.fehler || (s.sicherung.letzte ? 'Zuletzt ' + zeit(s.sicherung.letzte) + ', jede Nacht um ' + s.sicherung.stunde + ' Uhr.' : 'Noch keine. Jede Nacht um ' + s.sicherung.stunde + ' Uhr.');
    document.querySelector('[data-s=secSrv] small').textContent = !c.da || z && z.ok === false || tage !== null && tage <= 0 ? 'Claude fehlt' : tage !== null && tage < 31 ? 'Schlüssel läuft bald ab' : 'Claude verbunden';
    $('srvGer').replaceChildren(...s.geraete.map(g => { const r = document.createElement('div'), t = document.createElement('span'), k = document.createElement('small'), b = document.createElement('button'); r.className = 'rw'; t.textContent = g.name + (g.dieses ? ' (dieses Gerät)' : ''); k.textContent = 'Zuletzt ' + zeit(g.zuletzt) + ', angemeldet bis ' + tag(g.bis); t.append(k); b.type = 'button'; b.className = 'kn'; b.textContent = 'Abmelden'; b.onclick = async () => { b.disabled = true; await mitFehler(ruf('abmelden', { id: g.id })); g.dieses ? location.reload() : server(); }; r.append(t, b); return r; }));
    oleStand();
  }
  async function oleStand() { const o = await ruf('ole.status').catch(() => ({})); oleDa = !!o.verbunden; $('oleNeu').hidden = !o.da; $('oleNeu').querySelector('summary b').textContent = oleDa ? 'Verbunden' : 'Fehlt'; $('oleS').textContent = oleDa ? 'Darf in Ole nur hochladen.' : 'Einmal einfügen, dann geht „Zu Ole schicken“.'; $('oleWeg').hidden = !oleDa; oleKnopf(); }
  $('srvTest').onclick = async () => { $('srvTest').disabled = true; $('srvClaude').textContent = 'Claude wird gefragt …'; const r = await mitFehler(ruf('claudeTesten')); $('srvTest').disabled = false; await server(); if (r.error) $('srvClaude').textContent = r.error; };
  $('srvSichern').onclick = async () => { $('srvSichern').disabled = true; const r = await mitFehler(ruf('sichern')); $('srvSichern').disabled = false; server(); sag(r.error || 'Gesichert.'); };
  $('srvLes').onclick = () => $('srvDatei').click();
  $('srvDatei').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const E = $('srvErg'); E.hidden = false; E.textContent = 'Wird eingelesen …'; $('srvLes').disabled = true;
    try { const b = await anfrage('POST', '/api/import', f), T = document.createElement('table'), zeile = (art, ...l) => { const r = document.createElement('tr'); l.forEach(t => { const d = document.createElement(art); d.textContent = t; r.append(d); }); T.append(r); }; T.id = 'srvImp'; zeile('th', '', 'In der Datei', 'Auf dem Server'); zeile('td', 'Entwürfe', b.datei.entwuerfe, b.server.entwuerfe); zeile('td', 'Weitere Fassungen', b.datei.fassungen, b.server.fassungen); zeile('td', 'Bilder', b.datei.bilder, b.server.bilder);
      const p = document.createElement('p'), t = [b.neu + ' neu', b.schonDa + ' schon da']; if (b.aktualisiert) t.push(b.aktualisiert + ' aktualisiert'); if (b.daneben) t.push(b.daneben + ' zusätzlich angelegt, weil hier schon weitergebaut wurde'); if (b.unlesbar) t.push(b.unlesbar + ' unlesbar und ausgelassen'); p.textContent = t.join(', ') + '. Insgesamt liegen jetzt ' + b.server.gesamt + ' Entwürfe auf dem Server.'; const k = document.createElement('div'); k.style.width = '100%'; k.append(T, p); E.replaceChildren(k); }
    catch (x) { E.textContent = x.status ? x.message : 'Der Server ist nicht erreichbar.'; } $('srvLes').disabled = false; };
  $('oleOk').onclick = async () => { const v = $('oleF').value.trim(); if (!v) return $('oleF').focus(); $('oleOk').disabled = true; const r = await mitFehler(ruf('ole.verbinden', v)); $('oleOk').disabled = false; if (r.error) { $('oleS').textContent = r.error; return; } $('oleF').value = ''; oleStand(); };
  $('oleWeg').onclick = async () => { await mitFehler(ruf('ole.trennen')); oleStand(); }; zeigbar($('oleF'));

  // „Zu Ole schicken“: beim ersten Mal eine neue Website, danach eine neue Fassung derselben
  let geht = false; function oleKnopf() { const b = build(), k = $('zuOle'); k.hidden = !oleDa || phase !== 'done' || !b || !!b.example || !!b.temp || !!b.fern; if (k.hidden) return; k.disabled = geht || !!(b.ole && b.ole.html === b.html); k.textContent = geht ? 'Wird geschickt …' : !b.ole ? 'Zu Ole schicken' : b.ole.html === b.html ? 'Liegt in Ole' : 'Neue Fassung zu Ole schicken'; }
  $('zuOle').onclick = async () => { const b = build(); if (!b || geht) return; geht = true; oleKnopf(); const html = b.html, r = await mitFehler(ruf('ole.hoch', { kennung: b.id, name: b.name || b.ask, html: fuellen(html, bilderVon(b)) })); geht = false;
    if (!r.error) { b.ole = { url: r.url, fassung: r.fassung, html }; save(); sag(r.fassung > 1 ? 'Fassung ' + r.fassung + ' liegt in Ole.' : 'Die Seite liegt in Ole.'); } else if (build() === b) msg(r.error, true); oleKnopf(); };
  const altesZeigen = window.onlineZeigen; window.onlineZeigen = b => { altesZeigen(b); oleKnopf(); };
  const alteSet = window.renderSet; let zuletzt = 0; window.renderSet = () => { alteSet(); if (Date.now() - zuletzt > 2000) { zuletzt = Date.now(); server(); } };

  // Läuft auf dem Server ein Bau, zeigt ihn auch dieses Gerät. Wer gerade etwas anderes ansieht, bekommt nur Bescheid
  let gezeigt = ''; window.gnistaLauf = L => { if (busy || gezeigt === L.id) return; if (phase === 'done' && build() && !(L.kind === 'edit' && build().id === L.ziel) || $('ask').value.trim()) { gezeigt = L.id; return sag('Auf dem Server wird gerade gebaut: ' + L.ask.slice(0, 80)); } gezeigt = L.id; wieder(L).catch(e => console.error(e)); };
  verbinden(); oleStand(); server();
})();
