// Was fehlt noch, bevor eine Seite öffentlich werden darf? hart = Freischalten geht nicht.
const MAX = 40 * 1024 * 1024;
const ohneCode = h => h.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ');
const hatFormular = h => /<form\b[^>]*\sdata-kontakt(?=[\s=>])/i.test(ohneCode(h));
const hatSenden = h => /\bgnistaSenden\b/.test(h);

function pruefeHtml(html) {
  const p = [], sichtbar = ohneCode(html), text = sichtbar.replace(/<[^>]+>/g, ' '), add = (hart, t) => p.push({ hart, text: t });
  const platz = [...new Set((text.match(/\[[A-ZÄÖÜ][A-ZÄÖÜ0-9 .,\/-]+\]/g) || []).filter(x => !/^\[(IMPRESSUM|DATENSCHUTZ)\]$/.test(x)))];
  if (platz.length) add(true, 'Auf der Seite stehen noch Platzhalter: ' + platz.slice(0, 6).join(', ') + '. Trag die echten Angaben im Builder ein.');
  // Der Server lässt nichts von außen zu, solche Teile blieben leer
  const fremd = [...new Set([...sichtbar.matchAll(/<(?:script|img|iframe|video|audio|source|link)\b[^>]*?\s(?:src|href)\s*=\s*["']?\s*((?:https?:)?\/\/[^"'\s>]+)/gi)].map(m => m[1].replace(/^(?:https?:)?\/\//, '').split('/')[0]))];
  for (const m of html.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']?\s*((?:https?:)?\/\/[^"'\s>]+)/gi)) fremd.push(m[1].replace(/^(?:https?:)?\/\//, '').split('/')[0]);
  if (fremd.length) add(false, 'Die Seite will Inhalte von anderen Servern laden (' + [...new Set(fremd)].slice(0, 4).join(', ') + '). Das ist aus Datenschutz gesperrt, diese Teile fehlen.');
  const f = hatFormular(html);
  if (f && !hatSenden(html)) add(true, 'Das Kontaktformular ist nicht mit dem Versand verbunden. Sag dem Builder: „Mach das Kontaktformular sendefähig“.');
  if (!f && /<form\b/i.test(sichtbar) && /<textarea\b/i.test(sichtbar)) add(false, 'Die Seite hat ein Formular, das nichts verschickt. Soll es senden, sag dem Builder: „Mach das Kontaktformular sendefähig“.');
  return { formular: f, punkte: p };
}
function pruefe(seite, html) {
  const r = pruefeHtml(html), a = seite.angaben || {}, t = seite.texte || {}, fehlt = [['betreiber', 'Name'], ['strasse', 'Straße'], ['ort', 'PLZ und Ort'], ['email', 'E-Mail']].filter(([k]) => !a[k]).map(x => x[1]);
  // Mit zwei eigenen Texten braucht es die einzelnen Felder nicht
  if (fehlt.length && !(t.impressum && t.datenschutz)) r.punkte.push({ hart: true, text: 'Für Impressum und Datenschutz fehlt: ' + fehlt.join(', ') + '.' });
  if (r.formular && !seite.empfaenger) r.punkte.push({ hart: true, text: 'Es fehlt die E-Mail-Adresse, an die Anfragen gehen.' });
  r.bereit = !r.punkte.some(x => x.hart); return r;
}
module.exports = { pruefe, pruefeHtml, hatFormular, MAX };
