# M3 Schritt 3: Weltkarte 2 und Pass – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine zweite Weltkarte (Eiswelt), die man über einen Pass von Karte 1 erreicht. Dazu Platzhalter-Level 2-1 bis 2-F, damit der Weg durch Welt 2 durchspielbar ist.

**Architecture:**
- `WorldMap` bleibt das Datenformat. Neu sind die Punktart `gate` mit einem Ziel auf einer anderen Karte und die Liste `WORLD_MAPS`.
- Welche Karte gezeigt wird, folgt aus dem Punkt, an dem Kraxel steht (`lastNode` oder `arriveAt`). Level-IDs und Punkt-IDs sind über alle Karten eindeutig.
- Am Speicherformat ändert sich nichts.
- Ein Pass wird wie ein Level betreten (Sprung oder zweites Tippen). Die Karten-Szene startet dann mit `arriveAt` = Gegen-Pass neu.

**Tech Stack:** Phaser 4.2.1, TypeScript strict, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-kraxel-meilenstein-3-eiswelt-design.md` (§3, §6 Schritt 3)

## Global Constraints

**Code**
- TypeScript strict mit `erasableSyntaxOnly` und `verbatimModuleSyntax`, Importe enden auf `.ts`.
- `src/core` bleibt ohne Phaser und DOM.
- Kommentare und Testnamen auf Deutsch.
- Keine Zuteilungen pro Bild in heißen Pfaden.

**Pass und Karten**
- Auf Karte 1 wird der Platzhalter „FORTSETZUNG FOLGT“ (`teaser`) zum Pass `pass-1` (`kind: 'gate'`, Name „ZUM EISPASS“, Ziel Karte 2, Punkt `pass-2`). Er öffnet sich wie bisher durch den normalen Ausgang von 1-F.
- Karte 2 ist 16×12 Kacheln: Schnee, Tannen, Eisfelsen, gefrorener See. Sie hat diese Punkte:

| Punkt | Art | Name | Bemerkung |
|---|---|---|---|
| `pass-2` | `gate` | „ZUR ALMWIESE“ | Ziel Karte 1, Punkt `pass-1`; Start der Karte 2 |
| `2-1` | Level | „VERSCHNEITE ALM“ | |
| `2-2` | Level | „EISFALL“ | geheimer Ausgang G |
| `2-3` | Level | „GLETSCHERSPALTE“ | |
| `2-4` | Level | „FROSTGRAT“ | |
| `2-F` | Festung | „FROSTBURG“ | |
| `teaser-2` | Platzhalter | „FORTSETZUNG FOLGT“ | |

- Wege auf Karte 2:
  - `pass-2→2-1`: always
  - `2-1→2-2`: normal
  - `2-2→2-3`: normal
  - `2-3→2-4`: normal
  - `2-2→2-4`: secret, getrennt vom Weg über 2-3
  - `2-4→2-F`: normal
  - `2-F→teaser-2`: normal
- Das Band nach dem ersten Sieg über eine Festung zeigt den Text der jeweiligen Welt: Welt 1 „GRASWELT GESCHAFFT!“, Welt 2 „EISWELT GESCHAFFT!“.
- Alter Speicherstand: `lastNode: 'teaser'` wird beim Laden zu `'pass-1'`. Sonst fallen unbekannte oder nicht offene Punkte wie bisher auf den Start von Karte 1 zurück.
- Karte 2 bekommt eigene Kartenkacheln und einen eigenen Seitenhintergrund in den Farben der Eiswelt.

**Platzhalter-Level 2-1 bis 2-F**
- `world: 2`, Name mit „(BAUSTELLE)“, kurz (40–60 Kacheln), gültig, mit Eis `I`, durchspielbar.
- 2-2 hat zusätzlich ein geheimes Gipfelkreuz `G`.
- 2-F endet vorerst bei einem `Z`. Der Frostbock kommt in Schritt 6.
- Edelweiß: keine. Die Prüfung läuft mit `requireEdelweiss: false`, wie beim alten Platzhalter.

**Commits**
- Auf Deutsch, mit der Zeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Dateien einzeln stagen.
- Keine temporären Hooks in Commits.

## Review Focus

1. **Zurück über den Pass.** Wer auf Karte 2 am Gegen-Pass `pass-2` springt, landet auf Karte 1 am Pass `pass-1` und kann wieder zu jedem offenen Level der Welt 1 laufen. → Test (Kern) in Task 1, Browser-Check in Task 2.
2. **Ergebnis eines Levels der Welt 2.** Die Karte danach ist Karte 2. Kraxel steht am Level, neue Wege zeichnen sich ein. Das Band gibt es nur bei 2-F. → Test in Task 1 (`mapForLevel`, `openedBetween` auf `WORLD2`).
3. **Game Over in Welt 2.** Es geht zurück auf Karte 2, nicht auf Karte 1. → Task 2, über `mapForNode(lastNode)`. Browser-Check.
4. **Titel → Weiter mit `lastNode` auf Karte 2.** Die Karte 2 erscheint. → Test in Task 1 (`mapForNode`).
5. **Pass auf Karte 1 noch zu (1-F nicht geschafft).** Er ist nicht betretbar und wird als zu gezeichnet. → Test in Task 1 (`enterable`).

---

### Task 1: Karten-Daten, Pass, Platzhalter-Level

**Files:**
- Modify `src/core/worldmap.ts`:
  - `NodeKind` bekommt `'gate'`.
  - `MapNode` bekommt `gate?: { world: number; node: string }`.
  - `enterable` gilt für einen offenen `gate`.
  - `validateMap` prüft, dass ein `gate` ein Ziel hat.
  - `worldCleared` bleibt allgemein.
- Create `src/maps/index.ts`:
  - `WORLD_MAPS: readonly WorldMap[]`, also `[WORLD1, WORLD2]`
  - `mapForNode(id: string): WorldMap | undefined`
  - `mapForLevel(levelId: string): WorldMap | undefined`
  - `gateTarget(m: WorldMap, id: string): { map: WorldMap; node: string } | null`
- Modify `src/maps/world1.ts`: `teaser` wird zu `pass-1`, Art `gate`.
- Create `src/maps/world2.ts`.
- Modify `src/core/save.ts`: die Umschreibung `lastNode 'teaser'` → `'pass-1'`. Wenn die bestehende 1-F-Migration `teaser` auf `1-F` setzt, bleibt das in diesem Fall so.
- Modify `src/ui-text.ts`: `WORLD_CLEAR` wird zu `worldClearText(world: number): string`, oder zu einer Tabelle mit Einträgen für Welt 1 und 2.
- Create `src/levels/2-1.txt` bis `2-4.txt` und `2-F.txt` (Platzhalter).
- Test:
  - `src/core/worldmap.test.ts`
  - `src/maps/maps.test.ts` (neu)
  - `src/levels/placeholders.test.ts` (neu angelegt, für 2-x)
  - `src/core/save.test.ts`
  - `src/ui-text.test.ts`

**Interfaces:**
- Produces:
  - `WORLD2`, `WORLD_MAPS`, `mapForNode`, `mapForLevel`, `gateTarget`
  - `NodeKind 'gate'`
  - `worldClearText(world)`

- [ ] **Step 1: Write the failing tests**
  - `validateMap(WORLD2, levelIds)` und `validateMap(WORLD1, levelIds)` ergeben keine Fehler.
  - Alle Punkt-IDs sind über beide Karten eindeutig, und jede Level-ID kommt auf genau einer Karte vor.
  - `mapForLevel('2-3') === WORLD2`, `mapForNode('pass-1') === WORLD1`, `mapForNode('unbekannt') === undefined`.
  - `gateTarget(WORLD1, 'pass-1')` ergibt `{ map: WORLD2, node: 'pass-2' }`, und der Rückweg gilt ebenso.
  - Review Focus #5: `enterable(WORLD1, 'pass-1', save)` ist ohne 1-F-Sieg false und nach dem 1-F-Sieg true.
  - Auf Karte 2 ist `pass-2` immer offen und betretbar, sobald man auf Karte 2 ist.
  - Review Focus #2:
    - `openedBetween(WORLD2, vor, nach 2-1)` ergibt `[2-1→2-2]`.
    - Der geheime Ausgang von 2-2 öffnet `2-2→2-4`.
    - `worldCleared(WORLD2, …)` ist nur beim normalen Ausgang von 2-F true.
  - Review Focus #1 und #4: `nodeOpen(WORLD1, 'pass-1', save)` ist nach dem 1-F-Sieg true.
  - Laden: `lastNode 'teaser'` mit echtem 1-F-Eintrag (`levelRevs` gesetzt) ergibt `'pass-1'`.
  - `worldClearText(1) === 'GRASWELT GESCHAFFT!'` und `worldClearText(2) === 'EISWELT GESCHAFFT!'`. Die Pixelschrift kann alle Zeichen, und beide Texte passen bei Größe 2 in 256 px.
  - Platzhalter 2-1 bis 2-F:
    - gültig mit `requireEdelweiss: false`, `world: 2`, Name mit BAUSTELLE, enthält `I`
    - 2-2 hat genau ein `G`, die anderen keins
    - ein Dauerlauf mit Sprüngen erreicht jeweils das normale Ziel, wie im alten `placeholders.test.ts`
    - in 2-2 ist auch `G` erreichbar

- [ ] **Step 2: Run** `npx vitest run src/core src/maps src/levels src/ui-text.test.ts`. Expected: FAIL

- [ ] **Step 3: Implement.** Bestehende Aufrufer von `TEXT.WORLD_CLEAR` und `WORLD1` in der Karten-Szene und in der Spiel-Szene dürfen in diesem Task kompilierbar angepasst werden. Die Szenenlogik kommt in Task 2.

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Commit** `Weltkarte 2: Daten, Pass, Platzhalter-Level`

### Task 2: Karten-Szene mit zwei Welten

**Files:**
- Modify `src/scenes/MapScene.ts`:
  - Die Karte wird aus `arriveAt ?? lastNode` über `mapForNode` gewählt, ersatzweise `WORLD1`.
  - Kartenkacheln und Seitenhintergrund werden nach `map.world` gewählt.
  - Ein Pass wird wie ein Level betreten: `scene.restart` bzw. `scene.start('map', { arriveAt: target.node })`.
  - Das Pass-Sprite ist ein Wegweiser mit Pfeil. Es ist ein eigenes `mapGate`, nicht das Platzhalter-Schild.
  - Der Bandtext kommt aus `worldClearText(map.world)`.
- Modify `src/scenes/PlayScene.ts`: `openedBetween` und `nodeForLevel` laufen über `mapForLevel(levelId)` statt über `WORLD1`.
- Modify `src/gfx/map-tiles.ts`:
  - Kacheln der Eiswelt: Schnee in 2 Varianten, gefrorener See, verschneite Tanne, Eisfels, Eiskristall statt Blume.
  - `mapGate` gehört dazu.
  - Erzeugt wird pro Welt-Palette oder über eigene Namen mit `…Snow`, je nachdem, was im bestehenden Aufbau sauberer ist.
- Modify `src/gfx/textures.ts`: backen.
- Modify die Titel- und Game-Over-Wege, falls sie `WORLD1` fest annehmen. Per `grep` nach `WORLD1` in `src/scenes` suchen.

**Interfaces:**
- Consumes (Task 1): `WORLD_MAPS`, `mapForNode`, `mapForLevel`, `gateTarget`, `worldClearText`, `NodeKind 'gate'`.

- [ ] **Step 1: Write the failing tests.** Reine Teile werden getestet, die Szenen selbst nicht:
  - Kartensprites der Eiswelt und `mapGate` gibt es, sie enthalten nur Palettenzeichen, und volle Kacheln füllen die ganze Zelle (`map-tiles.test.ts`).
  - Für jede Zeichenart in `WORLD2.tiles` gibt es eine Kachel.
  - Gibt es eine reine Funktion für die Kachelwahl auf der Karte (etwa `mapTileFor(world, ch)`), wird sie getestet.

- [ ] **Step 2: Run** `npx vitest run src/gfx`. Expected: FAIL

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS

- [ ] **Step 5: Browser-Check**, hochkant und quer. Speicherstand per JS so setzen, dass 1-F geschafft ist (Format siehe `src/core/save.ts`). Danach den Speicherstand wiederherstellen.
  1. Auf Karte 1 zum Pass laufen und springen: Karte 2 erscheint mit Kraxel am Gegen-Pass.
  2. 2-1 betreten und das Gipfelkreuz erreichen, über die Entwickler-Abkürzung oder schnell durchspielen: zurück auf Karte 2 mit eingezeichnetem Weg zu 2-2.
  3. Zurück über den Pass auf Karte 1.
  4. Game Over in 2-1 führt zu Karte 2.

  Temporäre Hooks werden nicht committet.

- [ ] **Step 6: Commit** `Weltkarte 2: Karten-Szene mit Pass und Eiswelt-Kacheln`
