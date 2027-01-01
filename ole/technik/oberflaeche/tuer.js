/* Die Seite vor der Tür: zeigt, was gerade dran ist, und schickt das Passwort ab */
const TUER = document.documentElement.dataset.tuer;
document.querySelectorAll('[data-fuer]').forEach(e => { if (!e.dataset.fuer.split(' ').includes(TUER)) e.remove(); });
const f = document.querySelector('form');
if (f){
  const sag = t => { const p = f.querySelector('.fehler'); p.textContent = t; p.hidden = !t; }; f.querySelector('[type=password]').focus();
  f.onsubmit = async e => {
    e.preventDefault(); const w = Object.fromEntries(new FormData(f)), k = f.querySelector('button'); if (w.zwei !== undefined && w.neu !== w.zwei) return sag('Die beiden sind nicht gleich.'); sag(''); k.disabled = true; let r, j = {};
    try { r = await fetch(f.dataset.weg, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(w)}); j = await r.json(); } catch {}
    if (r?.ok) return location.replace('/' + location.hash); k.disabled = false; sag(j.fehler || 'Der Server antwortet gerade nicht. Versuch es gleich nochmal.'); if (r?.status === 401) setTimeout(() => location.reload(), 2500); const p = f.querySelector('[name=passwort]'); if (p){ p.value = ''; p.focus(); }
  };
}
