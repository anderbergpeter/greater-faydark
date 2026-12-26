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

## Den publika versionen (`atlas/open/`)

Saknas `atlas/world/`, som på GitHub Pages, visas i stället `atlas/open/`. Den innehåller inga modeller eller
texturer ur spelet: hus, murar, broar, dungeons och plan är nybyggda med egna ytor och CC0-texturer, och
markfärgerna är egna. Formerna är uppmätta i spelet: terrängen, trädens platser och varje byggnads väggar, tak,
höjder och material. Unrest är modellerat för hand efter samma mått. Väggar, golv, tak och de flesta
möbler följer de uppmätta formerna nära; statyer, stenblock, träd och ytornas bilder är egna.
Visa den lokalt med `http://localhost:8139/atlas/?open`. Bygg om den med `node atlas/tools/eq/build.mjs --open`.

## Styrning

| Inmatning | Funktion |
|---|---|
| Scrolla | Zooma mot muspekaren |
| Dra / högerdra | Flytta / vrid och luta |
| Klick, dubbelklick | Zoninfo, zooma in |
| W A S D, Q E | Flytta och vrid |
| F | Flyg fritt: mus och WASD, E eller mellanslag uppåt, Q neråt, Shift ger fart |
| V, knappen Gå | Gå till fots i naturlig storlek: mus och WASD, Shift springer, mellanslag hoppar. Golv, trappor och väggar håller emot. V lyfter igen |
| Pil ner / upp | Gå ner i närmaste dungeon, byt våning |
| T, reglaget Träd | Träd av och på, eller hur många som visas |
| L, M, N, H, / | Namn, moln, norr upp, hjälp, sök |
| Esc | Hela världen |

`#gfaydark` i adressen öppnar en zon direkt. `?t=18.5` väljer klockslag. Reglaget **Grafik** (eller G) går i fem steg från mycket låg till mycket hög. Mycket hög (eller `?ultra`) slår på volymmoln, solstrålar, speglingar, mjukare skuggor och tätare gräs. Det kräver ett starkt grafikkort: på en laptop med två grafikkort måste webbläsaren få det starka i Windows Inställningar, Bildskärm, Grafik.

## Hur världen byggs (`tools/eq/`)

| Steg | Vad det gör |
|---|---|
| `s3d.mjs`, `image.mjs` | Läser klientens arkiv (`.s3d`), zonfiler (`.wld`) och texturer |
| `classify.mjs` | Avgör vad varje textur är (gräs, väg, klippa, vatten, byggnad) och vilken växt varje objekt är |
| `zones.mjs` | Rastrerar varje zons mark med spelets egna höjder och färger, 8 fot per ruta |
| `layout.mjs` | Placerar zonerna: zonlinjer drar ihop, landmassor knuffar isär, havet hamnar på samma nivå. Zoner som delar gator eller korridorer i klienten (Freeport, Commonlands och Ro, Cabilis, Qeynos, Felwithe) ligger fast i förhållande till varandra (`RIGID`), kontrollerat mot klientens egna kartor |
| `foot.mjs`, `hang.mjs` | Bygger upp mark under städerna, och listar det som ändå hänger i luften |
| `compose.mjs` | Ett höjdfält för allt. Marken mellan zonerna är påhittad och eroderad |
| `passes.mjs` | Gångar mellan zonerna: en framkomlig väg genom varje zongräns |
| `tiles.mjs` | Terrängplattor i åtta nivåer, sjöar och alla träd |
| `structs.mjs`, `webp.mjs` | Städer, byggnader, dungeons och plan |
| `seat.mjs` | Ställer byggnader och föremål på den färdiga marken |
| `clear.mjs` | Tar bort träd som växer genom byggnader |
| `measure.mjs` | Mäter byggnader i ett rutnät: väggar, tak, golv och material |
| `simplify.mjs` | Tar bort punkter som inte behövs på plana ytor |
| `unrest.mjs` | Herrgården, häcklabyrinten och tunneln i Estate of Unrest |
| `vault.mjs` | Banken i North Freeport och husen runt torget |
| `paint.mjs` | Målar bankens egna bilder till `tex/bank.webp` (körs bara när de ändras) |
| `castle.mjs` | Fogar ihop Karnor's Castle med muren och hallen i Dreadlands: portar, gård, vallgrav, tak och murarnas höjd |
| `keep.mjs` | Karnor's Castle i den publika versionen: rum, möbler, facklor och ljus med egna ytor, och var kameran får gå under gården |
| `places.json` | Zonernas fastlagda platser. Låser världen så att en ändrad zon inte knuffar de andra |
| `paintestate.mjs`, `paintkarnor.mjs` | Bilderna till `tex/estate.webp` och `tex/karnor.webp` (`node paint.mjs estate` eller `karnor`) |
| `open.mjs`, `opengeo.mjs` | Ritar den publika versionens byggnader och dungeons efter måtten |
| `measured.mjs` | Lägger egna ytor på varje uppmätt vägg, golv och tak i den publika versionen, med zonens färgton, ljus från lampor och himmel, och syr ihop skarvarna så att inget glipar |
| `surfaces.mjs` | Vilket material varje yta i spelet motsvarar bland våra egna, sorterat för hand |
| `paintworld.mjs`, `means.json` | De egna ytorna i `tex/world.webp` (`node paint.mjs world`) och deras medelfärger |
| `rays.mjs` | Strålar genom en zon: ljus, skugga och kontroll av genomsikt |
| `labels.mjs` | Platsnamn och zonutgångar |

**Exakt från spelet:** terräng, vägar, vatten, byggnader, dungeons och var varje träd står.
**Utbytt:** träden, gräset och markens ytstruktur är moderna.
**Påhittat:** landet mellan zonerna och avstånden mellan kontinenterna. Städer och zoner utan träd i spelet får inga påhittade träd.
**Ändrat:** Unrest, Mistmoore och Cazic-Thule är vända ett halvt varv så att de ligger bortom sina ingångar. Mistmoores yttermurar når ner till marken och kryptan ligger under en kulle, eftersom spelet lämnar dem svävande på utsidan. North Ro, Oasis och South Ro ligger i rak linje längs samma strand. Highpass Hold håller isär Kithicor och East Karana i stället för att ligga under dem, och Paineel ligger i nivå med Toxxulia.

## Källor

- Terräng och modeller: den egna EverQuest-klienten.
- Zonlinjer: EQEmu/PEQ via [solenum/Everparser](https://github.com/solenum/Everparser).
- Platsnamn: Brewalls kartor via [devin-hart/nox-maps](https://github.com/devin-hart/nox-maps).
- Zoninfo: [wiki.project1999.com](https://wiki.project1999.com).
- Mark, bark, löv och byggmaterial i `tex/`: [Poly Haven](https://polyhaven.com) och [ambientCG](https://ambientcg.com), CC0.

Inofficiellt fanprojekt utan koppling till Daybreak Game Company. EverQuest är Daybreaks varumärke.
