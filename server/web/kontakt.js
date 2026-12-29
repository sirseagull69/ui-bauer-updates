// Wird vom Server in Seiten mit <form data-kontakt> eingesetzt. Die Seite ruft auf:
//   const a = await window.gnistaSenden(form)   // { ok: true } oder { ok: false, text: 'Grund' }
(() => {
  let marke = null, holt = null;
  const pause = ms => new Promise(r => setTimeout(r, ms)), ADR = '/_gnista/kontakt';
  const holen = () => holt || (holt = fetch(ADR, { cache: 'no-store' }).then(r => r.json()).then(d => { marke = { wert: d.marke, seit: Date.now(), warten: d.warten }; }).catch(() => {}).finally(() => { holt = null; }));
  const label = e => { const l = e.type === 'radio' || e.type === 'checkbox' ? e.closest('fieldset')?.querySelector('legend') || e.labels?.[0] : e.labels?.[0]; return (l?.textContent || e.getAttribute('aria-label') || e.placeholder || e.name || e.id || 'Feld').replace(/\s+/g, ' ').trim().replace(/[\s:*]+$/, '').slice(0, 80); };
  // Ein Feld, das Menschen nie sehen. Füllt es jemand aus, war es ein Programm.
  const falle = form => { if (form.querySelector('[name=gnista_leer]')) return; const d = document.createElement('div'); d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden'; d.innerHTML = '<input type="text" name="gnista_leer" tabindex="-1" autocomplete="off">'; form.append(d); };
  function felder(form) {
    const l = [];
    for (const e of form.elements) {
      if (e.name === 'gnista_leer' || e.disabled || /^(submit|button|reset|file|image|password)$/.test(e.type) || !/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) continue;
      if ((e.type === 'radio' || e.type === 'checkbox') && !e.checked) continue;
      const mehrere = e.type === 'radio' || e.type === 'checkbox', eigen = (e.labels?.[0]?.textContent || '').replace(/\s+/g, ' ').trim(), name = label(e);
      const wert = mehrere ? (eigen && eigen !== name && !/[:*]$/.test(eigen) ? eigen : e.value === 'on' ? 'ja' : e.value) : e.tagName === 'SELECT' ? [...e.selectedOptions].filter(o => o.value).map(o => o.textContent.trim()).join(', ') : e.value.trim();
      if (wert) l.push({ label: name, wert, art: e.type });
    }
    return l;
  }
  document.addEventListener('focusin', e => { const f = e.target.closest?.('form[data-kontakt]'); if (f) { falle(f); if (!marke) holen(); } });
  window.gnistaSenden = async form => {
    const nein = text => ({ ok: false, text });
    try {
      const l = felder(form); if (!l.length) return nein('Bitte füllen Sie das Formular aus.');
      if (!marke || Date.now() - marke.seit > 36e5) { marke = null; await holen(); }
      if (!marke) return nein('Gerade keine Verbindung. Bitte versuchen Sie es noch einmal.');
      const m = marke; marke = null; await pause(Math.max(0, m.seit + m.warten + 200 - Date.now()));
      const r = await fetch(ADR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ marke: m.wert, felder: l, leer: form.querySelector('[name=gnista_leer]')?.value || '' }), signal: AbortSignal.timeout(20000) });
      const d = await r.json().catch(() => ({})); return r.ok && d.ok === true ? { ok: true } : nein(d.text || 'Das hat nicht geklappt. Bitte versuchen Sie es später noch einmal.');
    } catch (e) { return nein('Gerade keine Verbindung. Bitte versuchen Sie es noch einmal.'); }
  };
})();
