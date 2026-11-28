# M3 Schritt 2: Dünnes Eis, Eiszapfen, Eiswasser, Rutschpinguin – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Gefahren der Eiswelt spielbar machen: dünnes Eis `D`, Eiszapfen (`R` in Welt 2), Eiswasser (`W` in Welt 2) und den Rutschpinguin `p`. Dazu kommt ein eigener Übungsplatz der Eiswelt.

**Architecture:**
- Es gibt einen neuen Übungsplatz `uebungsplatz-eis` mit `world: 2`. Er ist nur über `?level=` erreichbar, wie der bestehende Übungsplatz, und zeigt die Welt-2-Texturen.
- Aussehen und Klang von `R` und `W` richten sich nach `level.world`. Die Spielregeln bleiben gleich.
- Dünnes Eis ist eine neue feste Zelle mit Bruchfortschritt im `GameState`. Respawn stellt sie wieder her, genau wie die Brocken.
- Der Rutschpinguin ist eine dritte Gegnerart in `enemies.ts` mit eigenem Zustand (watscheln, ansetzen, rutschen).

**Tech Stack:** Phaser 4.2.1, TypeScript strict, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-kraxel-meilenstein-3-eiswelt-design.md` (§2.3–§2.6)

## Global Constraints

**Code**
- TypeScript strict mit `erasableSyntaxOnly` und `verbatimModuleSyntax`, Importe enden auf `.ts`.
- `src/core` bleibt ohne Phaser und DOM.
- Kommentare und Testnamen auf Deutsch.
- Die Bewegungswerte in `DEFAULT_TUNING` bleiben unverändert.
- Keine Zuteilungen pro Bild in heißen Pfaden.

**Dünnes Eis**
- Zeichen `D`. Es ist fest, man kann darauf stehen, und es ist nicht rutschig.
- Steht Kraxel darauf, bekommt es Risse. Nach insgesamt 0,5 s Stehen bricht es: Die Kachel verschwindet in Splittern, und Kraxel fällt.
- Die Risse haben 3 Stufen.
- Springt man vorher ab, bleibt der Fortschritt stehen. Er läuft beim nächsten Betreten weiter und wird nicht zurückgesetzt.
- Nach Tod oder Respawn ist alles dünne Eis wieder heil.
- Von unten angestoßen bricht es nicht. Gegner brechen es nicht.
- Stampfen bricht dünnes Eis sofort. Das ist eine **[Festlegung]**, die die Spec ergänzt: Erfahrene Spieler erwarten es.
- Events: `iceCrack {cx, cy, stage}` und `iceBreak {cx, cy}`.

**Eiszapfen**
- In Welt 2 ist `R` ein Eiszapfen: gleiche Regeln und Events wie der Brocken, eigenes Aussehen (schmal, hellblau) und eigener Klang.
- Gezeichnet wird nach `level.world`.

**Eiswasser**
- `W` in Welt 2 sieht aus wie Eiswasser und ist tödlich wie Bachwasser.

**Rutschpinguin**
- Zeichen `p`, 16×16.
- Er watschelt mit 24 px/s und dreht an Wänden und an Kanten um.
- Ist Kraxel waagerecht höchstens 6 Kacheln und senkrecht höchstens 1 Kachel entfernt, setzt der Pinguin 0,3 s an. Dann rutscht er mit 150 px/s in Kraxels Richtung.
- Beim Rutschen dreht er an Wänden um und rutscht über Kanten hinaus, fällt also hinunter.
- Nach 2,0 s Rutschen steht er auf und watschelt weiter.
- Draufspringen und Stampfen besiegen ihn in jedem Zustand. Seitliche Berührung ist ein Treffer. Kiesel und Enzian besiegen ihn.
- Ein rutschender Pinguin besiegt Käfer und Schnecken, die er berührt.
- Aussehen: ein eigener rundlicher Alpenpinguin mit Bommelmütze.

**Commits**
- Auf Deutsch, mit der Zeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Dateien einzeln stagen.
- Keine temporären Hooks oder Level in Commits.

## Review Focus

1. **Bruch unter einem Kraxel, der genau an der Kante zweier dünner Eiskacheln steht.** Beide Kacheln sammeln Fortschritt, solange er auf beiden steht. Bricht die erste, steht er noch auf der zweiten und fällt nicht vorzeitig. → Test in Task 2.
2. **Respawn mitten im Riss.** Fortschritt, Risse und gebrochene Kacheln sind alle zurückgesetzt, und die Darstellung baut die Kacheln wieder auf. → Test in Task 2. Die Darstellung wird im Browser geprüft.
3. **Pinguin rutscht gegen Kraxel, der mit Enzian unverwundbar ist.** Der Pinguin ist besiegt, und Kraxel nimmt keinen Schaden. Rutscht er gegen einen blinkenden Kraxel (nach einem Treffer), gibt es keinen zweiten Treffer. → Test in Task 3.
4. **Pinguin rutscht in Wasser oder in eine Grube.** Er verschwindet wie andere Gegner. Es gibt keinen Absturz und keine Endlosschleife. → Test in Task 3.
5. **Eiszapfen und Pinguin außerhalb des Bildes.** Der Pinguin wird erst aktiv, wenn er im Bild ist, nach derselben Regel wie die anderen Gegner. Er setzt nicht schon an, solange er außerhalb des Bildes ist. → Test in Task 3.

---

### Task 1: Übungsplatz der Eiswelt, Eiszapfen und Eiswasser nach Welt

**Files:**
- Create: `src/levels/uebungsplatz-eis.txt` (`name: Übungsplatz Eis`, `world: 2`).
  - Eisflächen mit sichtbarem Bremsweg vor einer Grube mit Eiswasser `W`, die man überspringen kann.
  - T-Kiste mit einer H-Kiste davor und eine Kraxelwand, die nur mit Steigeisen zu schaffen ist: 8 Kacheln hoch, nach `docs/superpowers/notes/2026-11-29-eiswelt-level-regeln.md`.
  - Die Grube am Ende der Eisfläche ist schon vor dem Anlauf sichtbar, oder die Eisfläche davor ist höchstens 6 Kacheln lang.
  - Mindestens 2 `R` über freiem Boden.
  - Am Ende `Z`, ein `S` in der Mitte, kein Edelweiß.
  - Platz am Ende für die Abschnitte aus Task 2 und 3: Task 2 und 3 hängen ihre Abschnitte vor dem Ziel an.
- Create: Tests in `src/levels/uebungsplatz-eis.test.ts`.
- Modify:
  - `src/gfx/sprites.ts`: Eiszapfen-Sprite, 16×16, schmal und spitz nach unten.
  - `src/render/world-view.ts`: `R` in Welt 2 als Eiszapfen. Das Wasser nimmt die Farben der Welt: in Welt 2 Eiswasser, hellblau und türkis mit Eisschollen-Glanz an der Oberfläche.
  - `src/audio/sfx.ts`: Klänge `icicleWarn` (klirren) und `icicleBreak` (splittern). `soundsForEvents(events, world = 1)` ordnet `rockWarn` und `rockBreak` in Welt 2 diesen Klängen zu.
  - `src/scenes/PlayScene.ts`: übergibt `level.world` an `soundsForEvents`.
  - `src/scenes/UiScene.ts`: Übernahme aus M3 Schritt 1. `specialShown` wird in `create()` zurückgesetzt, weil Phaser die Szene wiederverwendet. Sonst zeigt das HUD nach Titel → neues Spiel → Steigeisen das Schleuder-Symbol. Test über die reine Hilfsfunktion, falls möglich, sonst begründen.
  - Die vorhandenen Aufrufer und Tests von `soundsForEvents` passen weiter, weil Welt 1 der Standard ist.

**Interfaces:**
- Consumes (M3 Schritt 1): `Cell.Ice`, `T`-Kiste, `worldTextureKeys`.
- Produces: `soundsForEvents(events: readonly GameEvent[], world?: number): SoundName[]` und das Level `uebungsplatz-eis`.

- [ ] **Step 1: Write the failing tests**
  - Der Übungsplatz Eis ist gültig, hat `world: 2`, enthält `I`, `W`, `T` und mindestens 2 `R`, und hat ein Ziel.
  - Mit echten Eingaben über `stepGame`: Ein Läufer, der vor der Eiskante früh genug loslässt, kommt heil über die Grube. Wer erst an der Kante abspringt, kommt mit Anlauf ebenfalls hinüber. Die Grube ist also fair.
  - Ein Lauf von P bis zum Ziel mit Steigeisen aus der Kiste.
  - Die Wand ist mit echten Eingaben ohne Steigeisen nicht zu schaffen: stehen, dann Sprung + oben + Richtung, dazu ein Durchlauf über verschiedene Anlauf-Zeitpunkte. Mit Steigeisen klappt es aus dem Stand.
  - Ohne Helm und ohne Item ist das Ziel über H, dann T, dann die Wand erreichbar.
  - `soundsForEvents([rockWarn], 2)` ergibt `icicleWarn`, `soundsForEvents([rockWarn], 1)` und `soundsForEvents([rockWarn])` ergeben den bisherigen Klang. Dasselbe gilt für `rockBreak`.
  - Die Klänge sind voneinander verschieden. Das prüft der bestehende Test „Klänge verschieden“.
  - Das Eiszapfen-Sprite gibt es und es enthält nur Palettenzeichen.

- [ ] **Step 2: Run** `npx vitest run src/levels src/audio src/gfx`. Expected: FAIL

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Browser-Check** `?level=uebungsplatz-eis`, quer und hochkant:
  - Eis-Hintergrund und Welt-2-Kacheln.
  - Eiswasser.
  - Eiszapfen mit Warnung und Fall.

- [ ] **Step 6: Commit** `Eiswelt: Übungsplatz, Eiszapfen und Eiswasser`

### Task 2: Dünnes Eis

**Files:**
- Modify:
  - `src/core/types.ts`: `Cell.ThinIce = 9`, Events `iceCrack` und `iceBreak`.
  - `src/core/level.ts`: `D` → `Cell.ThinIce`.
  - `src/core/grid.ts`: dünnes Eis ist fest.
  - Create `src/core/thin-ice.ts`: `ThinIceState`, `createThinIce(level)`, `stepThinIce(s, dt): GameEvent[]`, `resetThinIce(s)`.
  - `src/core/game.ts`: in `stepGame` nach der Spielerbewegung; in `respawn` zurücksetzen.
  - Stampfen bricht sofort, an der Stelle, wo das Stampfen auf Felsblöcke wirkt.
  - `src/gfx/tiles.ts`: Kacheln für dünnes Eis in 4 Stufen, heil plus 3 Rissstufen.
  - `src/render/world-view.ts`: Rissstufe zeichnen, Splitter beim Bruch, Wiederaufbau bei `rebuild`.
  - `src/audio/sfx.ts`: Klänge `iceCrack` (leises Knacken) und `iceBreak` (Bersten).
  - `src/levels/uebungsplatz-eis.txt`: Abschnitt mit einer Kette aus dünnem Eis über Eiswasser.
- Test: `src/core/thin-ice.test.ts`, dazu Ergänzungen in `src/levels/uebungsplatz-eis.test.ts`.

**Interfaces:**
- Produces:
  - `THIN_ICE_TIME = 0.5`
  - `Cell.ThinIce`
  - `GameState.thinIce: ThinIceState`, mit einem `Float32Array` für den Fortschritt pro Zelle, einmal angelegt
  - die Events `iceCrack {cx, cy, stage: 1 | 2 | 3}` und `iceBreak {cx, cy}`

Stufe 3 ist der letzte Riss kurz vor dem Bruch. Die Grenzen liegen bei 1/4, 2/4 und 3/4 der Zeit. Das ist eine **[Festlegung]**: Die Spec nennt nur 3 Stufen.

- [ ] **Step 1: Write the failing tests**
  - `D` wird als feste Zelle eingelesen, man kann darauf stehen, und es rutscht nicht: gleiche Bremswege wie auf `#`.
  - Kraxel steht still auf `D`:
    - `iceCrack` der Stufe 1 nach ≈ 0,125 s, Stufe 2 nach ≈ 0,25 s, Stufe 3 nach ≈ 0,375 s.
    - `iceBreak` nach 0,5 s (jeweils ±1 Schritt).
    - Danach ist die Zelle leer, und Kraxel fällt.
  - Abspringen nach 0,3 s und wieder Landen: Bruch nach weiteren 0,2 s Stehen.
  - Review Focus #1: Kraxel steht genau über der Grenze zweier `D`.
    - Beide sammeln Fortschritt.
    - Bricht eine, solange er noch zur Hälfte auf der anderen steht, fällt er nicht.
    - Die zweite bricht danach ebenfalls.
  - Stoß von unten gegen `D`: kein Bruch.
  - Ein Käfer läuft über `D`: kein Bruch.
  - Stampfen auf `D` bricht sie sofort, mit `iceBreak` im Aufprallschritt.
  - Review Focus #2: Tod, nachdem eine Kachel gebrochen ist und eine andere einen Riss hat. Nach dem Respawn sind alle `D` wieder `Cell.ThinIce` mit Fortschritt 0, und `NOCHMAL` (`restartLevel`) setzt ebenfalls zurück.
  - Übungsplatz Eis: Eine Kette aus mindestens 4 `D` über Eiswasser ist im Gehen nicht zu schaffen, weil sie unter einem bricht. Im Rennen geht es. Beides mit echten Eingaben.

- [ ] **Step 2: Run** `npx vitest run src/core/thin-ice.test.ts src/levels`. Expected: FAIL

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Browser-Check:** Risse in 3 Stufen, Splitter, Fall und Wiederaufbau nach dem Tod.

- [ ] **Step 6: Commit** `Eiswelt: dünnes Eis`

### Task 3: Rutschpinguin

**Files:**
- Modify:
  - `src/core/enemies.ts`:
    - `EnemyKind` bekommt `'penguin'`.
    - Zustand: `mode: 'walk' | 'windup' | 'slide'` und `modeTimer`. Diese Felder sind für Käfer und Schnecke unbenutzt und stehen dort fest auf `'walk'`.
    - `ENEMY_SPEC.penguin`: speed 24, w 14, h 14, stompable true, turnAtEdges true.
    - Konstanten exportieren: `PENGUIN_RANGE_X = 6 * TILE`, `PENGUIN_RANGE_Y = TILE`, `PENGUIN_WINDUP = 0.3`, `PENGUIN_SLIDE_SPEED = 150`, `PENGUIN_SLIDE_TIME = 2.0`.
  - `src/core/level.ts`: `p` → Spawn `penguin`.
  - `stepEnemies` braucht dafür Kraxels Position. Die Signatur wird um den Spieler-Körper ergänzt, und alle Aufrufer werden angepasst.
  - `src/gfx/sprites.ts`: Pinguin-Bilder für watscheln (2), ansetzen (1), rutschen (1) und besiegt.
  - `src/render/world-view.ts`: Pinguin zeichnen.
  - `src/audio/sfx.ts`: Klang `penguinSlide` beim Losrutschen, über ein Event `penguinSlide`.
  - `src/levels/uebungsplatz-eis.txt`: Pinguin-Abschnitt auf einer Eisfläche, mit Käfer daneben.
- Test: `src/core/penguin.test.ts`, dazu Ergänzungen in `src/levels/uebungsplatz-eis.test.ts`.

**Interfaces:**
- Consumes: Task 2 (`Cell.ThinIce` ist fest; Pinguine brechen es nicht).
- Produces: `EnemyKind` mit `'penguin'`, das Event `penguinSlide`, die Konstanten oben.

- [ ] **Step 1: Write the failing tests**
  - Watscheln:
    - 24 px/s.
    - Dreht an einer Wand und an einer Kante um. Der Pinguin bleibt über 10 s auf seiner Fläche.
  - Auslösen:
    - Kraxel 5 Kacheln entfernt auf gleicher Höhe: nach 0,3 s rutscht der Pinguin mit 150 px/s auf ihn zu.
    - Kraxel 7 Kacheln entfernt oder 2 Kacheln höher: kein Auslösen.
  - Rutschen:
    - Dreht an einer Wand um.
    - Rutscht über eine Kante und fällt.
    - Steht nach 2,0 s auf und watschelt weiter.
  - Draufspringen besiegt ihn beim Watscheln und beim Rutschen. Stampfen besiegt ihn. Seitliche Berührung ist ein Treffer.
  - Kiesel besiegen ihn. Enzian-Berührung besiegt ihn.
  - Review Focus #3: Ein Pinguin rutscht gegen einen Kraxel mit Enzian, also ist der Pinguin besiegt und es gibt keinen Treffer. Gegen einen blinkenden Kraxel gibt es keinen zweiten Treffer.
  - Ein rutschender Pinguin trifft einen Käfer und eine Schnecke: beide besiegt (`defeat`-Events), der Pinguin rutscht weiter.
  - Review Focus #4: Ein Pinguin rutscht in Wasser bzw. in eine Grube. Er verschwindet nach den bestehenden Regeln für Gegner (`inWater` bzw. aus dem Level gefallen), ohne Ausnahme.
  - Review Focus #5: Ein Pinguin außerhalb des aktiven Bereichs setzt nicht an, auch wenn Kraxel in Reichweite wäre.
  - Übungsplatz Eis: Ein Lauf von P zum Ziel mit wachen Pinguinen und echter Kamera bleibt ohne Treffer. Der Bot springt über den rutschenden Pinguin oder auf ihn.

- [ ] **Step 2: Run** `npx vitest run src/core/penguin.test.ts src/levels`. Expected: FAIL

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Browser-Check:** Der Pinguin watschelt, setzt an, rutscht, wird besiegt und besiegt einen Käfer.

- [ ] **Step 6: Commit** `Eiswelt: Rutschpinguin`
