# Norrath Atlas

En interaktiv 3D-karta över alla zoner på **Project 1999** (Classic, Ruins of Kunark,
Scars of Velious) byggd i Three.js. Ingen byggkedja — allt är statiska filer.

## Starta

Dubbelklicka på **`Starta Norrath Atlas.bat`** i repots rot (kräver Python), eller kör
valfri statisk webbserver i repots rot och öppna `http://localhost:8139/atlas/`.
Sidan måste serveras över http (ES-moduler + fetch).

## Vad du ser

**Världen** — fem kontinenter (Antonica, Odus, Faydwer, Kunark, Velious) som 3D-öar med berg,
slätter, öknar och snö, plus haven mellan dem. Varje zon är markerad: utomhuszoner med flagga,
städer med torn, dungeons med en mörk portal, planen som svävande öar. Linjer visar zonlinjer,
streckade blå linjer båtrutter och lila linjer portaler. Hovra för info, klicka för panelen,
klicka igen (eller dubbelklicka) för att zona in.

**Zonvy** — zonens riktiga kartgeometri (Brewalls kartfiler, ~5 000 linjer per zon) i 3D ovanpå en
terräng som anpassats till kartans höjdvärden. Glödande ringar markerar zonlinjer, båtar och portaler
till angränsande zoner — klicka på en så "zonar" du dit och landar vid motsvarande inzonings-punkt.
Platser (POI:er) från kartfilerna visas som etiketter nära kamerans fokus.

## Kontroller

| Inmatning | Funktion |
|---|---|
| Vänster mus | Rotera |
| Höger mus / Shift + mus | Panorera |
| Scroll | Zooma |
| Klick | Välj zon / zona |
| **F** | Flygläge: WASD flyger, Q/E ner/upp, Shift snabbare, mus tittar |
| **L** | Visa/dölj etiketter |
| **Esc** | Tillbaka till världen |
| **/** | Sök zon |

Adressraden speglar läget (`#zone/gfaydark`, `#world/kunark`), så länkar går att dela.

## Data och källor

| Fil | Innehåll | Källa |
|---|---|---|
| `data/maps/*.bin` + `*.json` | Kartlinjer (x, y, z, färg) och etiketter per zon | Brewalls kartfiler via [devin-hart/nox-maps](https://github.com/devin-hart/nox-maps) (P99-urval; Nektulos och Lavastorm i originalversion) |
| `data/zones.json` | Zontabell, kopplingar med koordinater, världslayout, wiki-fält | `tools/zones_master.py` + EQEmu/PEQ `zone_points` via [solenum/Everparser](https://github.com/solenum/Everparser) + [wiki.project1999.com](https://wiki.project1999.com) |
| `data/wiki_zones.json` | Rådata från wikin: nivåer, ZEM, succor, angränsande zoner, beskrivning, platser | wiki.project1999.com (109 zonsidor, MediaWiki-API) |

Bygg om `zones.json` med:

```
python -I tools/build_data.py <zone_graph.json> data/wiki_zones.json
```

Koordinatkonvention: kartfilernas `x` är öst, `y` är syd (= `-Y` i spelets `/loc`), `z` är höjd.
I scenen är X = öst, Y = upp, Z = syd, så norr är alltid "uppåt" på skärmen i översiktsläget.

Världslayouten (var kontinenterna och utomhuszonerna ligger) är handplacerad i `tools/build_data.py`
(`ANCHORS`); städer, dungeons och planen placeras automatiskt intill sin granne på den sida där
zonlinjen sitter.
