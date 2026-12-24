# Otvoren sklop (sječe i drugi gubici krošnje) 2018+

Radni folder: `hist/<godina>.npy` (izlaz `historija_priprema.py`), `sj/` za međurezultat, `scl.json` = ljetni indeks scena (`historija_scene.py`).
`USF_DATA` = static/data grane `codex-forest` (visina, četinari, požari, općine). Pokretati iz radnog foldera: `PYTHONPATH=<ovaj folder> python tools/sjece/h.py`.

1. `h.py` → `sj/r.npz` (godina po pikselu; `d.py` = pravilo, `f.py` = maska požara)
2. `ch.py 2024,2025 4 400 1 izlaz.png` → isječci prije/poslije za provjeru okom; OBAVEZNO prije objave. `e.py` → poređenje s EFDA.
3. `iz.py` → `sjece_usk.tif` i `sume_usk.json` u `USF_DATA`

Zadnja godina nema potvrdu narednim ljetom, zato strožiji prag (u `d.py` `i<9`, `yr==2026`) — pomjeriti kad se doda nova godina, kao i opsege `range(2018,2027)`.
