# Norrath

Hela Project 1999-världen som ett enda landskap i webbläsaren. Zooma från alla fem kontinenterna ner till
grässtråna, gå ner i dungeons våning för våning och kliv genom portalerna till planen.

## Starta

1. Kör **`Bygg Norrath.bat`** en gång. Den läser din EverQuest-installation och skapar `atlas/world/`
   (cirka 300 MB, några minuter). Kräver Node 22 eller senare och Google Chrome.
   Ligger spelet någon annanstans: `node atlas/tools/eq/build.mjs "D:/Spel/EverQuest"`.
2. Kör **`Starta Norrath Atlas.bat`** (kräver Python) och öppna `http://localhost:8139/atlas/`.

`atlas/world/` innehåller modeller och texturer ur spelklienten. De tillhör Daybreak, ligger därför utanför
git och ska inte publiceras eller delas.

## Styrning

| Inmatning | Funktion |
|---|---|
| Scrolla | Zooma mot muspekaren |
| Dra / högerdra | Flytta / vrid och luta |
| Klick, dubbelklick | Zoninfo, zooma in |
| W A S D, Q E | Flytta och vrid |
| F | Flyg fritt |
| Pil ner / upp | Gå ner i närmaste dungeon, byt våning |
| L, M, N, H, / | Namn, moln, norr upp, hjälp, sök |
| Esc | Hela världen |

`#gfaydark` i adressen öppnar en zon direkt. `?q=0`, `1` eller `2` väljer grafikkvalitet och `?t=18.5` klockslag.

## Hur världen byggs (`tools/eq/`)

| Steg | Vad det gör |
|---|---|
| `s3d.mjs`, `image.mjs` | Läser klientens arkiv (`.s3d`), zonfiler (`.wld`) och texturer |
| `classify.mjs` | Avgör vad varje textur är (gräs, väg, klippa, vatten, byggnad) och vilken växt varje objekt är |
| `zones.mjs` | Rastrerar varje zons mark med spelets egna höjder och färger, 8 fot per ruta |
| `layout.mjs` | Placerar zonerna: zonlinjer drar ihop, landmassor knuffar isär, havet hamnar på samma nivå |
| `compose.mjs` | Ett höjdfält för allt. Marken mellan zonerna är påhittad och eroderad |
| `tiles.mjs` | Terrängplattor i åtta nivåer, sjöar och alla träd |
| `structs.mjs`, `webp.mjs` | Städer, byggnader, dungeons och plan |
| `labels.mjs` | Platsnamn och zonutgångar |

**Exakt från spelet:** terräng, vägar, vatten, byggnader, dungeons och var varje träd står.
**Utbytt:** träden, gräset och markens ytstruktur är moderna.
**Påhittat:** landet mellan zonerna och avstånden mellan kontinenterna.

## Källor

- Terräng och modeller: den egna EverQuest-klienten.
- Zonlinjer: EQEmu/PEQ via [solenum/Everparser](https://github.com/solenum/Everparser).
- Platsnamn: Brewalls kartor via [devin-hart/nox-maps](https://github.com/devin-hart/nox-maps).
- Zoninfo: [wiki.project1999.com](https://wiki.project1999.com).
- Mark, bark och löv i `tex/`: [Poly Haven](https://polyhaven.com), CC0.
