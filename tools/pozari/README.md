Opožarene površine USK po godini → `static/data/pozari_usk.json` (kopirati na `codex-forest`).

1. CI `pozari-izvori` osvježi `paketi/pozari/firms.csv` i `effis.geojson`.
2. `python scene.py sc_2027.json 2027 2027` — popis Sentinel-2 snimaka (treba i prethodna godina zbog stanja prije vatre).
3. `python obrisi.py 2027 d2027.pkl` — obris svakog požara (~5 min po godini).
4. `python drugi.py e26.pkl 2026` — drugi prolaz po EFFIS obrisima (e17, e22, e23, e26.pkl), pa:
   `VISINA=<visina_usk.tif> python vektor.py pozari_usk.json` — traži d2017.pkl … u radnom direktoriju; godinu dodati u petlju.

Arhiva sentinel-cogs nema cijele snimke za dio 2017. i proljeće 2018.; tamo ostaje EFFIS obris ili samo mjesto detekcije.
5. Požari bez detekcije (od 2019): `VISINA=… python bez.py 2027 b27.npz`, `python rub.py 2027 r27.pkl` (uslovi su u kand.py; traži i prethodni pozari_usk.json u static/data),
   pa `VISINA=… python bezdet.py pozari_usk.json r19.pkl … r27.pkl`. Poslije nove godine pregledati nasumičan uzorak na snimku prije/poslije.
6. `python provjereno.py pozari_usk.json` — obrisi potvrđeni s terena zamjenjuju mjerene.
