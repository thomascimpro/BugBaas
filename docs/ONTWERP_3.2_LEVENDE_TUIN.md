# BugBaas 3.2 "Levende tuin": ontwerp

Status: gereviewd door een tweede agent en gebouwd in 3.2.0, op basis van Klassiek 3.1.0.

## 1. Doel

BugBaas moet voelen als een klein tuintje dat leeft: alles reageert op je vinger, bugs hebben volume en een beloning is een moment. Stijl en indeling blijven herkenbaar en het spel wordt niet complexer.

### Wat niet verandert

- Geen nieuwe regels, valuta, punten, missies of schermen.
- Geen wijziging in Firestore, regels, beloningskansen of duelscores.
- Geen wijziging in de speelvelden van duel en minigames: daar telt timing.
- Kleuren (#102018, #15724f, #d7bd57, #fdfefb), volgorde van blokken en de vijf tabs blijven.
- Geen nieuwe npm-pakketten of native modules.
- Geen druk: geen nieuwe streaks, aftellers of meldingen.

## 2. Principes

1. Beweging betekent iets: waar kom ik vandaan, wat raak ik aan, wat heb ik gekregen.
2. Aanraken geeft binnen 100 ms reactie.
3. Klein bij vaak, groot bij zeldzaam.
4. Je hoeft nooit op een animatie te wachten. Enige uitzondering: de sluitknop van een beloning negeert de eerste 250 ms, zodat een vangtik hem niet wegtikt.
5. Alleen `transform` en `opacity`, op de native driver. Uitzondering: de bug die je zelf draait volgt je vinger via JavaScript.
6. Verminderde beweging op de telefoon: beweging wordt een fade van 120 ms en drukken wordt dekking 0,85.

## 3. Bewegingstaal (`src/components/motion.tsx`)

| Naam | Gebruik | Waarde |
|---|---|---|
| Tab wisselen | `ScreenTransition` | 210 ms, 18 px, 4 graden |
| Dieper of terug | `ScreenTransition` | 270 ms, 34 px, 9 graden |
| Trapje | `Stagger`, `enterIndex` | 30 ms per item, maximaal 6 items, 14 px, blokken 8 graden |
| Druk | `MotionPressable` | veer 9/220, schaal 0,96, 7 graden, 60 ms wachttijd bij scrollen |
| Druk, breder dan 250 px | `MotionPressable` | 40% van bovenstaande |
| Popup | `PopIn` | veer 9/95, 14 graden, 28 px |
| Beloningskaart | drie beloningsvensters | veer 9/95, open vanaf 40 graden |
| Voortgang | `ProgressFill` | 600 ms vanaf de vorige waarde |
| Teller | `CountUp` | 600 ms vanaf de laatst getoonde waarde |
| Zweven | `Float3D` | een draai van 800 ms, daarna 2 keer 4,8 s en dan stil |

## 4. Per onderdeel

| Onderdeel | Wat | Waar |
|---|---|---|
| Navigatiebalk | Een blad met steeltje glijdt naar de gekozen tab, de bug springt 4 px op, badges veren op. Labels 11 px, tabrol en aantal verzoeken voor schermlezers | `BottomNav.tsx` |
| Schermwissel | Nieuw scherm draait in 3D binnen vanaf de kant waar het ligt; terug komt van links. De arena vervaagt alleen, omdat speelvelden hun plek meten | `App.tsx` |
| Eerste bezoek | Blokken op Home en Profiel komen na elkaar binnen, alleen de eerste keer per sessie. Werkschermen (melding, detail, instellingen) niet | `Stagger` |
| Knoppen en kaarten | Zakken in en kantelen naar de vinger. Hoofdknoppen hebben een onderrand van 4 px | `MotionPressable`, `sharedStyles.ts` |
| Seizoenslucht | Winter sneeuw, lente bloesem, zomer stuifmeel, herfst blad. Vijf deeltjes op verschillende dieptes, achter de inhoud. Niet in arena en BugScan | `SeasonAir` |
| Dag en nacht | Heuvels en zon of maan achter de naam op Home. 's Nachts sterren, in de zomer vuurvliegjes, samen een animatie. Alles gedimd voor het contrast van de naam | `GardenSky.tsx`, `gardenTime.ts` |
| Tier-bug | Tik erop: hij springt en draait, met geluid en trilling. Geeft bewust geen punten | `TierBadge.tsx` |
| Draaibare bug | In het BugDex-detail draai je de bug 35 graden opzij en 12 graden verticaal. Vier lagen geven dikte, met een schaduw eronder. Alleen duidelijk zijwaarts slepen draait. Vanaf Episch loopt er een glans over | `Bug3D.tsx`, `Gleam` |
| Nieuwe bug | Kaart draait open, bug draait rond, sterren ploppen na elkaar. Blaadjes: Gewoon 8, Zeldzaam 12, Episch 18, Legendarisch 26, Mythisch 34. Dubbel: geen blaadjes. Bij meerdere beloningen achter elkaar speelt alleen de eerste volledig | `BugDexUnlockModal.tsx` |
| Bug gemeld | Bevestiging meteen zichtbaar, 10 bugs steken een keer over, vanzelf dicht na 2,5 s (was 8 s en 36 bugs) | `BugSplatBonusOverlay.tsx` |
| Tier omhoog en badge | Kaart draait open met 18 blaadjes | `RankUpModal.tsx`, `BadgeUnlockModal.tsx` |
| Ranglijst | Podium komt op in de volgorde 3, 2, 1 | `LeaderboardScreen.tsx` |
| Missies | Balken groeien; een klaarstaande claimknop wiebelt een keer | `HomeScreen.tsx` |
| Loopbugs | Zelfde aantal, maar over op de native driver | `WalkingBugsLayer.tsx` |
| Instellingen | Schakelaars schuiven. Nieuw: "Rustige tuin" en, op Android, "Trillen" | `SettingsScreen.tsx`, `feelPreferences.ts` |
| Trilling | Succes 20 ms, feest `[0, 20, 60, 40]`. Alleen Android; niet bij gewone tikken of tabs | `feelPreferences.ts` |

"Rustige tuin" zet alles stil wat vanzelf doorgaat: seizoenslucht, loopbugs, sterren, buddy en zweven. Hij staat vanzelf aan als de telefoon om minder beweging vraagt. In de achtergrond staan deze animaties altijd stil.

## 5. Wat de review heeft veranderd

Overgenomen: rustiger tabwissel, trapje alleen bij het eerste bezoek, stabielere veren, volledige steun voor verminderde beweging, een schakelaar voor sfeerbeweging, beloningen in een rij, het moment "bug gemeld", het juiste trilpatroon, toegankelijke tabs en schakelaars, minder werk voor vergrendelde BugDex-kaarten, en geen trilling of volledige draai bij tabs.

Bewust anders:

- Tabwissel houdt 4 graden 3D in plaats van 0, omdat 3D gevraagd is.
- De 12 loopbugs blijven in plaats van 4; hun vertraging kwam door de JavaScript-aansturing, en die is weg.
- Sterren en vuurvliegjes blijven, maar delen een animatie.

Bronnen van de review:

- https://developer.apple.com/design/human-interface-guidelines/motion
- https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
- https://developer.android.com/develop/ui/views/haptics/haptics-principles
- https://reactnative.dev/docs/animations

## 6. Nog te doen op echte telefoons

Soepelheid op een goedkoop Android-toestel, trillingen en TalkBack zijn niet op een echt toestel getest.
