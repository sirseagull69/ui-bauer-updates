/* Druckt eine Eintrittskarte. Das Startprogramm auf dem PC öffnet damit den Browser. */
import fs from 'node:fs'; import crypto from 'node:crypto';
const k = crypto.randomBytes(24).toString('base64url'); fs.mkdirSync('/daten/eintritt', {recursive:true}); fs.writeFileSync('/daten/eintritt/' + k, ''); console.log(k);
