// Karta za računar („Skini kartu”): USF_PIN=<4 cifre> node tools/karta_desktop_dodaj.mjs "<drive link>" "Naziv" ["opis"]
// Upisuje samo šifrat; PIN i link se NE commituju.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const D = createRequire(import.meta.url)('../static/js/drive-karte.js');
const [link, naziv, opis = ''] = process.argv.slice(2), pin = process.env.USF_PIN, fileId = D.driveId(link);
if (!/^\d{4}$/.test(pin || '') || !fileId || !naziv) { console.error('Upotreba: USF_PIN=<4 cifre> node tools/karta_desktop_dodaj.mjs "<drive link>" "Naziv" ["opis"]'); process.exit(1); }
const FAJL = new URL('../static/data/karta_desktop.json', import.meta.url);
let lista = []; try { lista = JSON.parse(readFileSync(FAJL, 'utf8')); } catch {}
const zapis = { id: naziv.toLowerCase().replace(/[^a-z0-9]+/g, '_'), naziv, opis, enc: await D.sifruj(await D.kljucIzPina(pin), { fileId }) };
writeFileSync(FAJL, JSON.stringify(lista.filter(k => k.id !== zapis.id).concat(zapis), null, 1) + '\n');
console.log('Upisano: ' + naziv);
