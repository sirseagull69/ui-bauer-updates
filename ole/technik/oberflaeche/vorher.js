/* Läuft vor allem anderen. Hell oder dunkel, wie zuletzt gewählt, damit beim Laden nichts aufblitzt */
try { const t = localStorage.getItem('thema'); if (t === 'dunkel' || (t === 'geraet' && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.dataset.theme = 'dark'; } catch {}
/* Gnista hält seine Formen beim Scrollen kurz an. In Ole und Valv sollen sie weiterlaufen. gnista/bundle.js bleibt unverändert,
   deshalb überhören wir hier genau die eine Anmeldung dafür. app.js stellt danach alles wieder her */
window.hoertZu = window.addEventListener;
window.addEventListener = function (art, tun, wie){ if (art === 'scroll' && this === window && wie?.capture && wie.passive) return; return window.hoertZu.call(this, art, tun, wie); };
