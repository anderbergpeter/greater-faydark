# Greater Faydark

En hyllning till EverQuest-zonen Greater Faydark, byggd i Three.js.
Du utforskar skogen som **Abac**, en male wood elf bard.

## Norrath Atlas

I mappen **`atlas/`** finns hela Project 1999-världen som ett enda 3D-landskap, från rymden ner till
grässtråna. Kör **`Bygg Norrath.bat`** en gång (läser din EverQuest-installation) och sedan
**`Starta Norrath Atlas.bat`**. Mer i `atlas/README.md`.

## Starta

Dubbelklicka på **`Starta Greater Faydark.bat`** — den startar en lokal server
och öppnar spelet i webbläsaren. (Kräver Python.)

Har du inte Python? Kör i stället `npx serve .` i mappen (kräver Node), eller
valfri statisk webbserver. Spelet kan inte öppnas direkt från `index.html` —
det måste serveras över http.

Klicka **Enter Norrath**, klicka sedan i bilden för att fånga musen.

Projektet är helt fristående (Three.js ligger i `vendor/`) — inga
installationer eller byggsteg behövs.

## Kontroller

| Tangent | Funktion |
|---|---|
| W A S D | Spring |
| Mus | Titta (klicka för att låsa) |
| Scroll | Zooma kameran |
| Space | Hoppa |
| M | Spela en melodi på lutan |
| 1 | Selo's Accelerando — trummor + springfart! |
| H | Visa/dölj hjälpfönstret |

## Att se

- **Kelethin** — trädstaden norrut längs stigen. Ställ dig på hissplattformen
  så åker den upp av sig själv (precis som... nästan som i originalet).
  Uppe i staden finns hyddor, lyktor och hängbroar mellan plattformarna.
- **Orc-lägret** — österut längs stigen. Crushbone-orcher vid en lägereld.
  En centurion patrullerar.
- **Wisps** — glödande irrbloss som vandrar i skogen.
- Självlysande svampar, eldflugor, ljusstrålar genom lövtaket, och en
  stjärnhimmel högt ovanför kronorna.

Ramla inte ner från Kelethin. Du tar fallskada. Det är en feature.
