(() => {
  const $ = id => document.getElementById(id), F = [['betreiber', 'Name oder Firma'], ['vertreten', 'Vertreten durch (Firma, Verein)'], ['strasse', 'Straße und Nummer'], ['ort', 'PLZ und Ort'], ['email', 'E-Mail im Impressum'], ['telefon', 'Telefon'], ['register', 'Register und Nummer'], ['ustid', 'Umsatzsteuer-ID'], ['aufsicht', 'Weitere Pflichtangaben (Beruf, Aufsicht)']];
  let key = '', alle = [], jetzt = null, basis = '', uhr = 0; try { key = sessionStorage.getItem('key') || ''; } catch (e) {}
  const zeigen = id => { for (const s of document.querySelectorAll('main>section')) s.hidden = s.id !== id; scrollTo(0, 0); };
  const sag = t => { $('meldung').textContent = t; clearTimeout(uhr); uhr = setTimeout(() => { $('meldung').textContent = ''; }, 7000); };
  const abmelden = () => { key = ''; try { sessionStorage.removeItem('key'); } catch (e) {} zeigen('anmelden'); $('key').focus(); };
  async function api(method, pfad, body, art) {
    let r; try { r = await fetch('/api/' + pfad, { method, headers: { Authorization: 'Bearer ' + key, ...(body !== undefined ? { 'Content-Type': art || 'application/json' } : {}) }, body: body === undefined ? undefined : art ? body : JSON.stringify(body) }); } catch (e) { throw new Error('Der Server ist nicht erreichbar.'); }
    const d = await r.json().catch(() => ({})); if (r.status === 401) abmelden(); if (!r.ok) throw new Error(d.error || 'Das hat nicht geklappt.'); return d;
  }
  const tut = (el, art, f) => el.addEventListener(art, async e => { e.preventDefault(); const k = e.submitter || (el.tagName === 'BUTTON' ? el : null); if (k) k.disabled = true; try { await f(e); } catch (x) { sag(x.message); } finally { if (k) k.disabled = false; } });
  const stand = s => s.wartet ? s.wartet + (s.wartet === 1 ? ' Anfrage wartet' : ' Anfragen warten') : s.online ? 'Öffentlich' : s.bereit ? 'Bereit' : 'Nicht öffentlich';

  async function laden() {
    const d = await api('GET', 'seiten'); alle = d.seiten; basis = d.basis; $('basis').textContent = '.' + basis; $('leer').hidden = !!alle.length;
    $('seiten').replaceChildren(...alle.map(s => {
      const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'), a = document.createElement('small'), e = document.createElement('em');
      n.textContent = s.angaben.betreiber || s.name; a.textContent = s.adresse.replace('https://', ''); e.textContent = stand(s); if (s.online && !s.wartet) e.className = 'an'; t.append(n, a); b.append(t, e); b.addEventListener('click', () => oeffne(s, true)); li.append(b); return li;
    }));
    zeigen('liste');
  }
  function oeffne(s, felder) {
    jetzt = s; $('sName').textContent = s.name;
    $('sStand').textContent = s.online ? 'Öffentlich unter ' + s.adresse.replace('https://', '') : 'Noch nicht öffentlich. Sehen kannst sie nur du.';
    const p = s.punkte.slice(); if (s.wartet) p.unshift({ hart: true, text: stand(s) + ' auf den Versand (Fehler: ' + (s.fehler || 'noch keiner') + '). Der Server versucht es weiter.' });
    $('sPunkte').replaceChildren(...p.map(x => { const li = document.createElement('li'); li.textContent = x.text; if (x.hart) li.className = 'hart'; return li; }));
    $('schalten').textContent = s.online ? 'Offline nehmen' : 'Freischalten'; $('schalten').className = s.online ? 'kn hell' : 'kn or'; $('schalten').disabled = !s.online && !s.bereit;
    $('ansehen').href = s.online ? s.adresse : s.vorschau; $('alteFassung').hidden = !s.alte; const l = $('loeschen'); l.textContent = 'Seite löschen'; l.classList.remove('sicher');
    if (felder) { $('empfaenger').value = s.empfaenger; $('domains').value = s.domains.join(', '); for (const [k] of F) $('a-' + k).value = s.angaben[k] || ''; $('tImpressum').value = s.texte.impressum || ''; $('tDatenschutz').value = s.texte.datenschutz || ''; zeigen('seite'); }
  }
  const hoch = async (name, datei) => api('PUT', 'seiten/' + name, await datei.arrayBuffer(), 'text/html');

  const zwei = document.createElement('div'); zwei.className = 'zwei'; for (const [k, t] of F) { const d = document.createElement('div'), l = document.createElement('label'), i = document.createElement('input'); l.htmlFor = i.id = 'a-' + k; l.textContent = t; i.autocomplete = 'off'; d.append(l, i); zwei.append(d); } $('angaben').append(zwei);
  tut($('login'), 'submit', async () => { key = $('key').value.trim(); await laden(); try { sessionStorage.setItem('key', key); } catch (e) {} $('key').value = ''; });
  $('neu').addEventListener('click', () => { $('neuForm').reset(); zeigen('hoch'); $('name').focus(); });
  for (const b of document.querySelectorAll('[data-zurueck]')) tut(b, 'click', laden);
  tut($('neuForm'), 'submit', async () => { const n = $('name').value.trim(); if (alle.some(s => s.name === n)) throw new Error('„' + n + '“ gibt es schon. Öffne die Seite und lade dort eine neue Fassung hoch.'); oeffne(await hoch(n, $('datei').files[0]), true); sag('Hochgeladen.'); });
  tut($('neueDatei'), 'change', async () => { const f = $('neueDatei').files[0]; if (!f) return; try { oeffne(await hoch(jetzt.name, f)); sag('Neue Fassung hochgeladen.'); } finally { $('neueDatei').value = ''; } });
  tut($('daten'), 'submit', async () => {
    oeffne(await api('PATCH', 'seiten/' + jetzt.name, { empfaenger: $('empfaenger').value, domains: $('domains').value.split(/[\s,;]+/).filter(Boolean), angaben: Object.fromEntries(F.map(([k]) => [k, $('a-' + k).value])), texte: { impressum: $('tImpressum').value, datenschutz: $('tDatenschutz').value } })); sag('Gespeichert.');
  });
  $('schalten').addEventListener('click', async () => { $('schalten').disabled = true; try { oeffne(await api('PATCH', 'seiten/' + jetzt.name, { online: !jetzt.online })); sag(jetzt.online ? 'Die Seite ist jetzt öffentlich.' : 'Die Seite ist offline.'); } catch (e) { sag(e.message); oeffne(jetzt); } });
  tut($('alteFassung'), 'click', async () => { oeffne(await api('POST', 'seiten/' + jetzt.name + '/zurueck')); sag('Die vorige Fassung ist zurück.'); });
  // Löschen braucht zwei Klicks, es lässt sich nicht zurücknehmen
  tut($('loeschen'), 'click', async () => { const l = $('loeschen'); if (!l.classList.contains('sicher')) { l.classList.add('sicher'); l.textContent = 'Wirklich endgültig löschen'; return; } await api('DELETE', 'seiten/' + jetzt.name); await laden(); sag('Gelöscht.'); });
  if (key) laden().catch(e => { sag(e.message); if (key) zeigen('anmelden'); }); else abmelden();
})();
