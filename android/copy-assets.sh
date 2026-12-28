#!/bin/bash
# Kopira web fajlove u android/app/src/main/assets/
# Pokrenuti iz korijenskog direktorija projekta: bash android/copy-assets.sh

set -euo pipefail

ASSETS_DIR="android/app/src/main/assets"

rm -rf "$ASSETS_DIR"
mkdir -p "$ASSETS_DIR"
mkdir -p "$ASSETS_DIR/static"
mkdir -p "$ASSETS_DIR/geo"

# Glavni fajlovi
cp index.html "$ASSETS_DIR/"
cp manifest.json "$ASSETS_DIR/"
cp sw.js "$ASSETS_DIR/"

# Ikone
cp icon-192.png "$ASSETS_DIR/"
cp icon-512.png "$ASSETS_DIR/"
cp icon-maskable-512.png "$ASSETS_DIR/"
cp apple-touch-icon.png "$ASSETS_DIR/"

# GeoJSON / KML podaci (opciono, ne ruši build ako fajl ne postoji)
cp -r geo/* "$ASSETS_DIR/geo/" 2>/dev/null || true
cp -r static/* "$ASSETS_DIR/static/" 2>/dev/null || true

echo "Assets kopirani u $ASSETS_DIR/"
echo "Ukupna velicina: $(du -sh $ASSETS_DIR | cut -f1)"

# Fail the build instead of shipping an APK that needs the network to boot.
for asset in index.html static/libs/leaflet.min.js static/libs/leaflet.min.css static/libs/proj4.js static/libs/turf.min.js static/libs/sql-wasm.js static/libs/sql-wasm.wasm static/js/firebase-init.js static/js/road-design.js static/js/deadtrees-layer.js static/js/efda-layer.js static/js/dem-local.js static/js/dem-worker.js static/js/odjeli.js static/js/nagib-poligon.js static/js/tacke.js static/js/usk-slojevi.js static/js/sastojina.js static/data/visina_usk.tif static/data/cetinari_usk.tif static/js/zima.js static/js/tlo-potkornjak.js static/js/vegetacija.js static/js/sjekacke.js static/js/primka.js static/js/ikone.js static/js/otvorenost.js static/js/put-izvjestaj.js static/js/put-stampa.js static/js/oznake-lista.js static/js/legenda-klase.js static/js/podrucje.js static/js/slojevi-brzo.js static/js/desktop.js static/js/put-teren.js static/js/pozar-opasnost.js static/js/pozari-odjeli.js static/js/pozari-povrsine.js static/data/pozari_usk.json static/js/historija.js static/js/sumarstvo.js static/js/potkornjak.js static/js/legenda.js static/data/potk_usk.json static/data/potk_usk.tif static/data/sume_usk.json static/data/sjece_usk.tif static/js/nazad.js static/js/klima.js static/data/klima_usk.tif static/data/klima_usk.json static/data/klima_niz.json static/data/susa_usk.tif static/data/susab_usk.tif static/data/susa_usk.json static/data/historija_usk.tif static/data/historija_usk.json static/data/trend_usk.tif static/js/inventura.js static/js/mjerenja-profil.js static/js/sqlite-stream.js static/js/slika-karte.js static/js/teren3d.js static/js/drive-karte.js static/js/skini-kartu.js static/data/karta_desktop.json static/js/karte-admin.js static/js/wayback.js static/js/sentinel-scene.js static/data/wayback_izdanja.json static/data/karte_drive.json static/data/kml_drive.json static/data/karte_github.json static/fonts/dancing-script-latin-700-normal.woff2 static/fonts/dancing-script-latin-ext-700-normal.woff2 static/data/zima_paketi.json static/data/tlo_usk.tif static/data/tlo_usk.json static/data/zima.json static/data/zima/10/558/369.webp static/data/opcine_usk.geojson static/data/dem_opcine.tif static/data/efda_opcine.tif static/data/efda_opcine.json static/data/opcine5.geojson static/libs/geotiff.js; do
  test -s "$ASSETS_DIR/$asset" || { echo "Missing offline asset: $asset" >&2; exit 1; }
done
