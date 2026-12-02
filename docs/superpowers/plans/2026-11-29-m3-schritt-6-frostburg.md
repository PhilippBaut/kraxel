# M3 Schritt 6: Frostburg mit Frostbock Ferdl – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Festung der Eiswelt wird echt: Level 2-F „Frostburg“ mit dem Zwischengegner „Frostbock Ferdl“. Danach erscheint das Band „EISWELT GESCHAFFT!“ zum ersten Mal richtig.

**Architecture:**
- Arena, Tür, Kamera-Sperre, Gipfelkreuz und Respawn aus M2 nutzen beide Bosse gemeinsam.
- Der Bosszustand bekommt eine Art (`kind: 'murmel' | 'frostbock'`). Die Phasenlogik des Frostbocks liegt in einem eigenen Modul `src/core/frostbock.ts`.
- Eiszapfen beim Aufprall entstehen als zusätzliche fallende Brocken über der Arena. Dafür wird die Steinschlag-Logik aus M2 wiederverwendet: Warnung, Fall, Bruch.
- Die Burg der Welt 2 bekommt eisblaue Steinkacheln.

**Tech Stack:** Phaser 4.2.1, TypeScript strict, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-kraxel-meilenstein-3-eiswelt-design.md` (§5), dazu die Levelregeln in `docs/superpowers/notes/2026-11-29-eiswelt-level-regeln.md`.

## Global Constraints

**Code**
- TypeScript strict mit `erasableSyntaxOnly` und `verbatimModuleSyntax`, Importe enden auf `.ts`.
- `src/core` bleibt ohne Phaser und DOM.
- Kommentare und Testnamen auf Deutsch.
- Die Bewegungswerte bleiben unverändert.
- Keine Zuteilungen pro Bild in heißen Pfaden.
- Der Murmelkönig verhält sich unverändert. Alle bestehenden Boss- und 1-F-Tests bleiben grün.

**Frostbock Ferdl**
- Ein eigener Steinbock mit Eiszapfen-Hörnern, 32×32, Zeichen `Y`. Die Zelle ist unten links des 2×2-Körpers, wie bei `X`.
- Validierung wie beim Murmelkönig: höchstens ein Boss (`X` oder `Y`), nur in einer Arena, keine `Z`, Kopffreiheit ≥ 5, rechte Wand.
- Phasen:
  1. **Scharren:** 1,0 s am Platz, er blickt zu Kraxel.
  2. **Ansturm:** Er rennt mit 6 Kacheln/s in Blickrichtung, ohne zu bremsen, bis er an die Arenawand prallt (feste Zelle vor ihm).
  3. **Benommen:** 1,5 s mit Sternchen. Der Aufprall löst 2 Eiszapfen aus, die mit Vorwarnung an Arena-Spalten fallen. Sie fallen nie über seinem Körper und nie in die 3 Spalten direkt vor der Wand, an die er geprallt ist. Die Spalten wählt ein fest gesäter Zufall, der im Test vorhersagbar ist.
  4. **Umdrehen:** 0,4 s, dann wieder Scharren.
- Treffer:
  - Ein Treffer zählt nur in „Benommen“, durch Draufspringen (Stampfregel wie beim Käfer) oder Stampfen.
  - Danach ist er unverwundbar bis zum Ende von „Benommen“, mindestens 0,8 s: `max(0,8, Rest der Benommenheit)`.
  - Der weiße Blitz dauert 0,12 s, aus einem eigenen Feld, wie beim Murmelkönig.
  - Nach jedem Treffer wird er schneller: Scharren −0,25 s, Ansturm +1,5 Kacheln/s.
  - Drei Treffer besiegen ihn.
- Berührung außerhalb von „Benommen“ kostet einen Treffer (`damagePlayer`). Kiesel prallen ab. Der Enzian schützt Kraxel, besiegt den Frostbock aber nicht.
- Respawn setzt ihn auf voll zurück, und alle Aufprall-Eiszapfen verschwinden.
- Nach dem Sieg liegt er `BOSS_LIE` lang da. Erst dann erscheint das Gipfelkreuz mittig auf dem Arenaboden.
- Events: `bossCharge`, `bossBump`, `bossHit {hits}`, `bossDefeated`. Die Aufprall-Eiszapfen melden `rockWarn`, `rockFall` und `rockBreak` wie die Brocken.

**Festung 2-F „Frostburg“**
- Kopfzeile `stil: burg` und `world: 2`. In Welt 2 ist die Burg aus eisblauem Stein: eigene Kacheln und eigener Hintergrund, über die Welt-Tabelle `WORLD_LOOK` bzw. `worldTextureKeys(2, 'burg')`.
- Ca. 120 Kacheln plus Arena, die Arena ist 16 breit.
- Eisböden, dünnes Eis über `W` nach den Regeln, mindestens 4 Eiszapfen `R`, Pinguine erlaubt.
- Keine Edelweiß, mit `requireEdelweiss: false`.
- Ein `S` direkt vor der Arena.
- Rechts der Arena mindestens 8 Spalten Mauer.
- Der Arenaboden ist aus Eis `I`: Kraxel rutscht ohne Steigeisen.
- Die Arena hat eine feste Decke, an der die Aufprall-Eiszapfen hängen.
- Es gelten die Eis-Regeln aus der Notiz und die Steigerung aus Schritt 5: die Festung ist schwerer als 2-4.
- Name ohne BAUSTELLE: `Frostburg`.

**Speicherstand**
- `LEVEL_REVS` + `'2-F': 1`. Damit verschwinden alte Platzhalter-Siege, und das Band „EISWELT GESCHAFFT!“ kommt beim ersten echten Sieg.

**Commits**
- Auf Deutsch, mit der Zeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Dateien einzeln stagen.
- Keine temporären Hooks oder Level in Commits.

## Review Focus

1. **Kraxel steht auf dem Eisboden direkt vor der Wand, auf die der Frostbock zurennt.**
   - Wer rechtzeitig über ihn springt, landet hinter ihm und rutscht nicht in ihn hinein. Er prallt an die Wand und ist benommen.
   - Das gilt mit und ohne Steigeisen.
   - → Test in Task 1 (Kern) und Task 3 (im Level).
2. **Ein Aufprall-Eiszapfen und Kraxel, der gerade auf dem Kopf des benommenen Frostbocks landet.**
   - Kein Zapfen fällt auf diese Stelle, weil keiner über seinem Körper fällt.
   - → Test in Task 1.
3. **Respawn während Zapfen fallen.**
   - Alle Aufprall-Zapfen sind weg, die festen `R` des Levels sind wieder da, und der Frostbock ist voll.
   - → Test in Task 1.
4. **Zwei Treffer in einer Benommenheit** sind unmöglich, wie beim Murmelkönig.
   - → Test in Task 1.
5. **Der Murmelkönig ist unverändert.**
   - Alle bestehenden Tests in `boss.test.ts` und `level-1-F.test.ts` bleiben grün, ohne inhaltliche Änderung.
   - → Task 1.

---

### Task 1: Frostbock im Kern

**Files:**
- Modify: `src/core/boss.ts`
  - `BossState` bekommt `kind`.
  - Gemeinsame Teile (Arena, Tür, `summitSpawn`, Blitz, Liegen) bleiben dort.
  - `stepBoss` verteilt nach Art.
- Create: `src/core/frostbock.ts`
  - Konstanten: `FROST_PAW = 1.0`, `FROST_PAW_STEP = 0.25`, `FROST_CHARGE = 6`, `FROST_CHARGE_STEP = 1.5`, `FROST_STUN = 1.5`, `FROST_TURN = 0.4`, `FROST_ICICLES = 2`.
  - Funktionen: `stepFrostbock(s, dt, t, jumpHeld): GameEvent[]` und `frostIcicleColumns(arena, bossBody, bumpDir, seed): [number, number]`.
- Modify: `src/core/level.ts` (`Y` → Spawn `boss` mit Art `frostbock`; Validierung für X und Y gemeinsam).
- Modify: `src/core/game.ts` (Respawn entfernt die Aufprall-Zapfen).
- Modify: `src/core/rockfall.ts` (dynamische Zapfen hinzufügen, die beim Respawn verschwinden).
- Modify: `src/core/types.ts` (Events `bossCharge` und `bossBump`).
- Test: `src/core/frostbock.test.ts` (neu), dazu Ergänzungen in `src/core/level.test.ts`.

**Interfaces:**
- Produces:
  - `BossState.kind`
  - die Konstanten oben
  - die Events `bossCharge {dir}` und `bossBump {dir}`
  - `addIcicle(s, cx)` oder Gleichwertiges in `rockfall.ts`
  - `frostIcicleColumns`

- [ ] **Step 1: Write the failing tests**
  - Einlesen: `Y` in einer Arena ist gültig. `X` und `Y` zusammen sind ungültig. `Y` ohne Arena ist ungültig. `Z` mit `Y` ist ungültig.
  - Phasenfolge mit Zeiten:
    - Scharren 1,0 s, Blick zu Kraxel.
    - Ansturm mit 6 Kacheln/s bis zur Wand.
    - `bossBump` und Benommen 1,5 s.
    - 2 Zapfen mit `rockWarn`.
    - Umdrehen 0,4 s.
    - Danach Scharren in die andere Richtung.
  - Nach jedem Treffer gilt: Scharren −0,25 s, Ansturm +1,5 Kacheln/s.
  - Treffer:
    - Draufspringen in Benommen zählt. Stampfen in Benommen zählt.
    - Berührung im Scharren, Ansturm oder Umdrehen ist `hurt`.
    - Kiesel prallen ab.
    - Mit Enzian gibt es kein `hurt` und keinen Treffer. Ein Stampfer in Benommen zählt trotzdem.
  - Review Focus #4: Kraxel hält Sprung und hüpft auf dem Kopf. Pro Benommenheit gibt es genau ein `bossHit`, über drei Runden `hits` 1, 2, 3.
  - Blitz: `flash > 0` für 0,12 s nach einem Treffer, `invuln` ist unabhängig davon.
  - Drei Treffer ergeben `bossDefeated`. Das Gipfelkreuz erscheint erst nach `BOSS_LIE`, nie im selben Schritt.
  - Review Focus #2: `frostIcicleColumns` gibt nie eine Spalte unter dem Körper zurück und nie eine der 3 Spalten vor der Prallwand. Prüfen über viele Saaten und Lagen. Die Saat ist deterministisch.
  - Review Focus #1: Kraxel steht auf Eis 1 Kachel vor der Wand. Der Frostbock rennt an. Kraxel springt im richtigen Moment. Er wird nicht getroffen, und der Frostbock ist danach benommen. Das gilt ohne Steigeisen und mit Steigeisen.
  - Review Focus #3: Tod während 2 Zapfen fallen. Nach dem Respawn gibt es keine dynamischen Zapfen mehr, die Level-`R` sind wieder an der Decke, und der Frostbock steht mit `hits` 0 im Scharren.
  - Review Focus #5: Die bestehenden Murmelkönig-Tests bleiben unverändert grün.

- [ ] **Step 2: Run** `npx vitest run src/core`. Expected: FAIL

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Commit** `Frostbock Ferdl im Kern`

### Task 2: Frostbock und Frostburg sichtbar

**Files:**
- Modify:
  - `src/gfx/boss-sprites.ts`: Frostbock-Bilder für Scharren (2), Ansturm (2), Benommen mit Sternchen, Umdrehen und Besiegt.
  - `src/render/world-view.ts`: Frostbock zeichnen, Blitz, Blinken, Staub beim Ansturm, Aufprall-Wackeln.
  - `src/audio/sfx.ts`: Klänge `bossCharge` (Hufgetrappel) und `bossBump` (dumpfer Aufprall mit Klirren).
  - `src/gfx/world-keys.ts` und `src/gfx/textures.ts`: eisblaue Burg für Welt 2, z. B. `tiles-burg-w2` und `bg-burg-w2-*`. Welt 1 behält ihre Schlüssel.
  - `src/scenes/PlayScene.ts`: Burg-Schlüssel nach Welt.
  - `src/scenes/GalleryScene.ts`: Frostbock-Bilder.
- Test: `src/gfx/sprites.test.ts` bzw. `src/gfx/boss-sprites.test.ts`, `src/gfx/world-keys.test.ts`, `src/audio/sfx.test.ts`.

**Interfaces:**
- Consumes (Task 1): `BossState.kind`, Phasen des Frostbocks, Events.

- [ ] **Step 1: Write the failing tests**
  - Die Frostbock-Bilder sind da. Jedes ist 32×32, nutzt nur Palettenzeichen, hat die unterste Reihe besetzt, und die Bilder unterscheiden sich voneinander.
  - `worldTextureKeys(2, 'burg')` gibt eigene Schlüssel zurück, `worldTextureKeys(1, 'burg')` unverändert `tiles-burg` / `bg-burg-*`.
  - Die neuen Klänge sind verschieden und in `EVENT_SOUND` eingetragen.

- [ ] **Step 2: Run.** Expected: FAIL

- [ ] **Step 3: Implement.** Das Aussehen ist eigen, ein Alpen-Steinbock mit Eiszapfen-Hörnern. Keine Anlehnung an bekannte Spielfiguren.

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Browser-Check** auf dem Platzhalter 2-F: ein `Y` und eine Arena vorübergehend in einer Scratch-Kopie, nicht committen. Alternativ direkt in Task 3. Ein kurzer Blick auf alle Phasen, hochkant und quer.

- [ ] **Step 6: Commit** `Frostbock und Frostburg: Grafik und Ton`

### Task 3: Level 2-F Frostburg

**Files:**
- Modify: `src/levels/2-F.txt` (ersetzt den Platzhalter).
- Create: `src/levels/level-2-F.test.ts`.
- Modify: `src/levels/placeholders.test.ts` (2-F herausnehmen; ist die Liste danach leer, die Datei löschen, den natürlichen Spieler aber in `test-helpers.ts` behalten).
- Modify: `src/core/save.ts` (`'2-F': 1`) und `src/core/save.test.ts`.

**Interfaces:**
- Muster: `src/levels/level-1-F.test.ts`, also Festung, Kampf-Skript, Respawn und Mitnahme. Dazu `src/levels/level-kit.ts`.
- Tests:
  - Aufbau: gültig, `stil: burg`, `world: 2`, rund 120 plus 16 Kacheln, genau ein `Y`, Arena 16 breit, mindestens 8 Mauerspalten rechts.
  - Arena: der Boden aus `I`, eine Decke vorhanden.
  - Zählungen: mindestens 4 `R`, `S` direkt vor der Tür, keine Edelweiß.
  - Gruben nach den Eis-Regeln.
  - Landestellen mit echter Kamera.
  - Kampf-Skript: drei Treffer, Sieg, Gipfelkreuz, kein Treffer für Kraxel. Das gilt ohne Item, mit Helm und mit Steigeisen.
  - Respawn in der Arena: am Steinmännchen, Tür offen, Frostbock voll, dann klappt der Kampf.
  - Der ganze Weg in einem Zug.
  - Review Focus #1 im Level.
  - Speicherstand: Ein Platzhalter-Sieg ohne Version geht verloren. Danach führt ein echter Sieg zu `openedBetween` mit `2-F→teaser-2`, und `worldCleared` ist true.

- [ ] **Step 1:** Tests schreiben → FAIL.
- [ ] **Step 2:** Level bauen, bis alles grün ist.
- [ ] **Step 3: Browser-Durchlauf** hochkant und quer, `?level=2-F`: Tür, Kamera, alle Phasen, drei Treffer, Kreuz, danach das Band auf der Karte.
- [ ] **Step 4: Commit** `Festung 2-F: Frostburg mit Frostbock`
