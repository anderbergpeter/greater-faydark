# Norrath Atlas

Hela **Project 1999**-världen (Classic, Ruins of Kunark, Scars of Velious) som en enda sammanhängande
3D-karta i Three.js. Zooma steglöst från hela Norrath ner till en druidring. Ingen byggkedja — allt är
statiska filer.

## Starta

Dubbelklicka på **`Starta Norrath Atlas.bat`** i repots rot (kräver Python), eller kör valfri statisk
webbserver i repots rot och öppna `http://localhost:8139/atlas/`. Sidan måste serveras över http.

## Hur världen är byggd

- **Geografin kommer från zonlinjerna.** Varje zonlinje säger att punkten (x, y) i zon A är samma plats
  som (x', y') i zon B. Med en förskjutning per zon blir det ett minsta-kvadrat-problem som löses i
  `tools/layout_solver.py`; kontinenterna (separata komponenter som bara hänger ihop via båtar) placeras
  sedan i förhållande till varandra i `tools/world_layout.py`. Dungeons hamnar under sina ingångar, planen
  svävar ovanför sina portaler.
- **Zonerna ritas med sin riktiga kartgeometri** (Brewalls kartfiler): svarta linjer blir låga murar,
  bruna linjer stigar, blå linjer vatten, resten tunna band i sin kartfärg. Under ligger en terräng som
  anpassats till kartans höjdvärden, färgad efter biom, med skog/stenar/kaktusar utströdda där kartan är tom.
- **Landmärken** kommer från kartfilernas platsetiketter: druidringar blir stencirklar, läger tält med eld,
  torn torn, butiker hus, zonlinjer glödande portaler osv. Etiketterna visas närmast kamerans fokus.
- **Kontinentsockel**: ett lågt landmassemesh fyller ut mellan zonerna så varje kontinent blir en ö med kust.
- **Lager**: ytan (städer, utomhuszoner, planen i skyn), Underjord 1 (dungeons med ingång från ytan) och
  Underjord 2 (dungeons under dungeons, t.ex. Lower Guk, Sol B). I underjorden visas ytan som en skugga.

## Kontroller

| Inmatning | Funktion |
|---|---|
| Scroll | Zooma mot muspekaren |
| Vänster mus | Rotera |
| Höger mus | Panorera |
| Klick | Zon- eller landmärkesinfo; klick på en zonlinje-portal följer den |
| Dubbelklick | Zooma ner på zonen |
| **Pil ner / upp** | Byt lager (underjord / ytan) |
| **F** | Flygläge: WASD flyger, Q/E ner/upp, Shift snabbare, mus tittar |
| **L** | Visa/dölj etiketter |
| **Esc** | Hela världen |
| **/** | Sök zon |

Adressraden speglar läget (`#z/gfaydark`, `#c/kunark`), så länkar går att dela.

## Data och källor

| Fil | Innehåll | Källa |
|---|---|---|
| `data/maps/*.bin` + `*.json` | Kartlinjer (x, y, z, färg) och etiketter per zon | Brewalls kartfiler via [devin-hart/nox-maps](https://github.com/devin-hart/nox-maps) (P99-urval; Nektulos och Lavastorm i originalversion) |
| `data/zone_graph.json` | Zonlinjer med koordinater på båda sidor (PEQ `zone_points`) | [solenum/Everparser](https://github.com/solenum/Everparser) |
| `data/wiki_zones.json` | Nivåer, ZEM, succor, angränsande zoner, beskrivning, platser | [wiki.project1999.com](https://wiki.project1999.com) (MediaWiki-API) |
| `data/zones.json` | Sammanställd zontabell, kopplingar, världsplacering (`off`, `level`), wiki-fält | byggs av `tools/build_data.py` |

Bygg om `zones.json` med:

```
python -I tools/build_data.py data/zone_graph.json data/wiki_zones.json
```

Koordinatkonvention: kartfilernas `x` är öst, `y` är syd (= `-Y` i spelets `/loc`), `z` är höjd.
I scenen är X = öst, Y = upp, Z = syd (1 enhet = 10 EQ-fot), så norr är uppåt på skärmen.

## Kända begränsningar

- EQ:s zoner passar inte ihop perfekt; hopsömnaden har restfel på upp till ~4 500 EQ-fot
  (t.ex. Eastern Wastes–Iceclad, Dreadlands–Burning Woods). Överlappande zoner löses genom att den zon
  vars egen kartgeometri ligger närmast får äga marken.
- Båtrutter saknar geometri; haven mellan kontinenterna är placerade för hand.
- Freeport, Commonlands med flera använder dagens Live-kartor, eftersom P99-versionerna saknas i kartpaketet.
