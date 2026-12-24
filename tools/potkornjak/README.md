# Sumnjiva mjesta u četinarima (slojevi `potk_usk.*`)

Koristi `tools/sjece/g.py` (mreža, visina, četinari, ljetni kompoziti) i `sj/r.npz` iz `tools/sjece/h.py`. Radni folder kao tamo, `USF_DATA` = static/data grane `codex-forest`, `PYTHONPATH=tools/potkornjak:tools/sjece`.

1. `a.py` → `pk/R.npz` (NDMI zrelih četinara prema medijanu kantona) i poređenje signala s kasnijim gubitkom
2. `c.py` → `pk/n.npz` (nalaz); `ch.py 0 izlaz.png` → isječci sa snimaka, OBAVEZNO pogledati prije objave
3. `iz.py` → `potk_usk.tif` i `potk_usk.json`

Nova godina: pomjeriti indeks zadnjeg ljeta (9 = 2026) u `c.py`/`iz.py` i godine u `iz.py` i `ch.py`. Traženje uzroka nije moguće sa snimka: prorjeda i vlaka daju isti pad.
