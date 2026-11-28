# M3 Schritt 1: Eis und Steigeisen – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rutschiges Eis (`I`) und die Steigeisen (`T`-Kiste) spielbar machen, Texturen pro Welt vorbereiten und den Trefferblitz des Murmelkönigs reparieren.

**Architecture:**
- Eis ist eine neue feste Zelle `Cell.Ice`. `stepPlayer` nimmt am Boden auf Eis kleinere Beschleunigungs-, Brems- und Rutsch-Werte, außer Kraxel trägt Steigeisen.
- Die Steigeisen sind ein zweites Spezial-Item (`SpecialItem = 'sling' | 'crampons'`) und laufen über dieselben Wege wie die Schleuder: Kiste, Aufsammeln, Treffer, Spielrunde.
- Darstellung: Eisblock-Kachel, Steigeisen an Kraxels Stiefeln, HUD-Symbol. Die Texturschlüssel werden pro Welt gewählt.

**Tech Stack:** Phaser 4.2.1, TypeScript strict, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-kraxel-meilenstein-3-eiswelt-design.md` (§2.1, §2.2, §6 Schritt 1)

## Global Constraints

**Code**
- TypeScript strict mit `erasableSyntaxOnly` und `verbatimModuleSyntax`, Importe enden auf `.ts`.
- `src/core` bleibt ohne Phaser und DOM.
- Kommentare und Testnamen auf Deutsch.
- Die Bewegungswerte in `DEFAULT_TUNING` bleiben unverändert.
- Keine Zuteilungen pro Bild in heißen Pfaden.

**Eis**
- Zeichen `I`: fester Block wie `#`. Rutschig ist er nur, wenn Kraxel darauf steht.
- Auf Eis gilt: `groundAccel` ×0,3, `groundDecel` ×0,12, `skidDecel` ×0,15.
- Geh- und Renntempo, Sprünge, Wandsprung und Kraxeln bleiben gleich.
- Maßgeblich ist die Kachel unter Kraxels Fußmitte.
- Gegner rutschen nicht.

**Steigeisen**
- Kiste `T`: ohne Helm gibt sie den Helm, sonst die Steigeisen.
- Die Steigeisen sind ein Spezial-Item. Ein neues Spezial-Item ersetzt das alte, ein Treffer nimmt sie vor dem Helm, und sie schließen den Helmschutz ein.
- Wirkung: kein Rutschen auf Eis, `climbBudget` ×2.
- Kein Aktionsknopf.
- Sichtbar an den Stiefeln, HUD-Symbol an der Stelle des Schleuder-Symbols.
- Sie werden über Level hinweg mitgenommen.

**Commits**
- Auf Deutsch, mit der Zeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Dateien einzeln stagen.
- Keine temporären Hooks oder Level in Commits.

## Review Focus

1. **Landung mit Schwung auf Eis:** Springt Kraxel mit voller Rennfahrt auf eine Eisfläche, rutscht er weiter. In der Luft ändert sich nichts. Die Luftwerte bleiben also auch beim Absprung von Eis gleich. → Test in Task 1.
2. **Steigeisen nach NOCHMAL oder Tod:** Wer mit Steigeisen ins Level kam, hat sie nach dem Respawn wieder (`startSpecial`). Wer sie erst im Level fand, verliert sie wie die Schleuder. → Test in Task 1.
3. **Rutschen gegen eine Wand:** Kraxel bleibt stehen, `vx` wird 0. Es gibt kein Zittern und kein falsches Wandrutschen am Boden. → Test in Task 1.
4. **Fußmitte genau auf einer Kachelgrenze:** Die Regel ist eindeutig, und zwar dieselbe wie bei der Bodenerkennung. Halb Eis und halb Fels wird nach der Mitte entschieden. → Test in Task 1.
5. **Schleuder und Steigeisen im Wechsel:** Wer die Schleuder trägt und eine `T`-Kiste öffnet, bekommt die Steigeisen statt der Schleuder. Danach verschwindet der Aktionsknopf. Wer die Steigeisen trägt und eine `J`-Kiste öffnet, bekommt die Schleuder. → Tests in Task 1 (Kern) und Task 2 (Knopfsichtbarkeit über die reine Hilfsfunktion).

---

### Task 1: Eis und Steigeisen im Kern

**Files:**
- Modify: `src/core/types.ts` (`Cell.Ice = 8`, `ItemKind` + `'crampons'`, `SpecialItem = 'sling' | 'crampons'`), `src/core/level.ts` (`I` → `Cell.Ice`, `T` → Kiste mit `{ kind: 'item', item: 'crampons' }`), `src/core/grid.ts` (Eis ist fest überall, wo `Ground` fest ist), `src/core/player.ts` (Eisphysik, Kraxel-Budget), `src/core/blocks.ts` (T-Kiste: erst der Helm), `src/core/pickups.ts` (Spezial-Items allgemein: ein neues ersetzt das alte)
- Test: `src/core/ice.test.ts` (neu), dazu Ergänzungen in `src/core/items.test.ts` und `src/core/level.test.ts`

**Interfaces:**
- Produces:
  - `Cell.Ice`
  - `ICE_ACCEL_MUL = 0.3`, `ICE_DECEL_MUL = 0.12`, `ICE_SKID_MUL = 0.15`, `CRAMPON_CLIMB_MUL = 2`, exportiert aus `src/core/player.ts`
  - `onIce(p: PlayerState, grid: TileGrid): boolean`: Kraxel steht, und die Kachel unter der Fußmitte ist `Cell.Ice`
  - `SpecialItem` mit `'crampons'`
  - `ItemKind` mit `'crampons'`

- [ ] **Step 1: Write the failing tests**
  - Level-Einlesen:
    - `I` wird zu `Cell.Ice` und ist fest.
    - `T` wird zu einer Kiste mit Item `crampons`.
    - Unbekannte Zeichen bleiben Fehler.
  - Bremsweg aus voller Rennfahrt (`runSpeed`), Richtung losgelassen: auf Eis mindestens 5× so lang wie auf `#`.
  - Beschleunigen aus dem Stand bis `walkSpeed`: auf Eis mindestens 3× so lange.
  - Umdrehen auf Eis: Die Rutschphase dauert mindestens 4× so lange.
  - Mit Steigeisen auf Eis: Bahn, Bremsweg und Beschleunigung sind Bild für Bild gleich wie auf `#`.
  - Sprunghöhe und Sprungweite aus dem Stand: auf Eis gleich wie auf `#`.
  - Review Focus #1: Absprung mit `runSpeed` von `#`, Landung auf Eis. In der Luft gleich wie ohne Eis, nach der Landung lange weiterrutschen.
  - Review Focus #3: Rutschen gegen eine Wand ergibt `vx === 0`. Am Boden gibt es kein `wallSlide`, und die Position zittert nicht (mehrere Bilder stillstehen).
  - Review Focus #4:
    - Fußmitte über `I`, die Ecke über `#`: rutschig.
    - Fußmitte über `#`, die Ecke über `I`: nicht rutschig.
    - Fußmitte genau auf der Grenze: nach derselben Rundung wie die Bodenerkennung, mit einer Festlegung im Test.
  - Kraxeln mit Steigeisen reicht doppelt so hoch, gemessen als gekraxelte Höhe an einer hohen Wand: `2 × climbBudget`, ohne Steigeisen `1 × climbBudget`.
  - Kisten und Items:
    - T-Kiste ohne Helm: Helm.
    - Mit Helm: Steigeisen. Aufsammeln setzt `special = 'crampons'` und `helm = true`, mit Event `powerUp crampons`.
    - Mit Schleuder: T gibt Steigeisen, die die Schleuder ersetzen.
    - Mit Steigeisen: J gibt die Schleuder, die die Steigeisen ersetzt.
    - Mit Steigeisen: T gibt Bonus-Kristalle, wie die Schleuder auf die Schleuder.
  - Treffer mit Steigeisen: Die Steigeisen sind weg, der Helm bleibt.
  - Review Focus #2:
    - Mit `createGame(level, session, { special: 'crampons' })` gestartet: nach Tod und Respawn wieder Steigeisen.
    - Im Level gefunden und dann gestorben: weg.
    - `runAfterLevel` gibt `special: 'crampons'` weiter.
  - Gegner auf Eis: Ein Käfer läuft auf `I` mit derselben Geschwindigkeit wie auf `#`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/core/ice.test.ts src/core/items.test.ts src/core/level.test.ts`
Expected: FAIL (unbekanntes Zeichen `I` bzw. `T`, fehlende Exporte)

- [ ] **Step 3: Implement**
  - Eisphysik in `moveHorizontal`/`stepFree` über Faktoren, ohne neues Tuning-Objekt pro Bild.
  - Kraxel-Budget dort, wo `climbLeft` beim Stehen aufgefüllt wird, und in `createPlayer`.
  - Prüfen, dass `Cell.Ground` überall gleich behandelt wird, wo `Cell.Ice` fest sein muss:
    - Kollision
    - Plattform- und Arena-Prüfungen in `level.ts`
    - Steinschlag-Decke und Brocken-Spalte
    - `pit-shade`
  - Die anderen Fundstellen von `Cell.Ground` per `grep` durchgehen und im Bericht auflisten.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run` and `npx tsc --noEmit`
Expected: alles grün

- [ ] **Step 5: Commit** `Eis und Steigeisen im Kern`

### Task 2: Eis und Steigeisen sichtbar, Texturen pro Welt, Übungsplatz

**Files:**
- Modify:
  - `src/gfx/tiles.ts` oder `src/gfx/textures.ts`: Eisblock-Kachel in jeder Welt-Palette, hellblau mit Glanz, 1 px dunkle Umrandung wie Stil A. Eine Reihe von `I` soll oben eine durchgehende Kante haben.
  - `src/gfx/sprites.ts`: HUD-Symbol `iCrampon`, Steigeisen-Zacken an den Stiefeln.
  - `src/render/world-view.ts`: Eiszellen zeichnen, Steigeisen an Kraxel, Aufsammel-Sprite `crampon` für `item: 'crampons'`.
  - `src/scenes/UiScene.ts`: Steigeisen-Symbol an der Stelle des Schleuder-Symbols. Der Aktionsknopf erscheint nur mit der Schleuder.
  - `src/scenes/BootScene.ts`: Texturen für Welt 1 und 2 backen.
  - `src/scenes/PlayScene.ts`: Kachel- und Hintergrund-Schlüssel nach `level.world` wählen.
  - `src/levels/uebungsplatz.txt`: Eis-Abschnitt.
- Create: `src/gfx/world-keys.ts` mit der reinen Funktion `worldTextureKeys(world: number, style?: 'burg'): { tiles: string; bg: (layer: 'sky' | 'far' | 'hills' | 'clouds') => string }`
- Test: `src/gfx/world-keys.test.ts`, `src/levels/uebungsplatz` (Tests im bestehenden Übungsplatz-Test), dazu Ergänzungen in `src/gfx/sprites.test.ts` und `src/gfx/textures.test.ts`

**Interfaces:**
- Consumes (Task 1): `Cell.Ice`, `SpecialItem` mit `'crampons'`, `ItemKind` mit `'crampons'`, `onIce`.
- Produces: `worldTextureKeys`. Schlüssel `tiles-w1`, `tiles-w2`, `bg-w1-sky` … `bg-w2-clouds`. Für Burg bleiben `tiles-burg` und `bg-burg-*`, wie bisher für beide Welten gleich, bis Schritt 6.

- [ ] **Step 1: Write the failing tests**
  - `worldTextureKeys`:
    - `(1)` → `tiles-w1`, `bg-w1-sky`
    - `(2)` → `tiles-w2`, `bg-w2-hills`
    - `(2, 'burg')` → `tiles-burg`, `bg-burg-far`
    - eine unbekannte Welt ergibt einen Fehler
  - Sprites und Texturen:
    - Das Sprite `iCrampon` gibt es, mit nur Palettenzeichen.
    - Die Eiskachel gibt es für die Welten 1 und 2 und unterscheidet sich von `#`.
  - Übungsplatz:
    - Es gibt einen Eis-Abschnitt mit `I`, mindestens 12 Kacheln lang, mit `T`-Kiste.
    - Es gibt eine Wand, die man ohne Steigeisen nicht erklimmen kann, mit Steigeisen aber schon. Beides wird mit echten Eingaben über `stepGame` geprüft.
    - Die bestehenden Übungsplatz-Tests bleiben grün.
  - Aktionsknopf: Die reine Hilfsfunktion für den Aktionsknopf gibt mit `special: 'crampons'` false zurück und mit `'sling'` true. Gibt es keine, dann `carriesSling` als reine Funktion herauslösen.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/gfx src/levels`
Expected: FAIL

- [ ] **Step 3: Implement.** Texturen werden einmal beim Booten gebacken, nicht pro Level.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run` and `npx tsc --noEmit`
Expected: alles grün

- [ ] **Step 5: Browser-Check** (`?level=uebungsplatz`, hochkant und quer):
  - Kraxel rutscht auf Eis.
  - Die T-Kiste gibt Helm bzw. Steigeisen.
  - Die Steigeisen sind an den Stiefeln und im HUD zu sehen.
  - Kein Aktionsknopf mit Steigeisen.
  - Die hohe Wand ist nur mit Steigeisen zu schaffen.

Temporäre Hooks nicht committen.

- [ ] **Step 6: Commit** `Eis und Steigeisen sichtbar, Texturen pro Welt`

### Task 3: Trefferblitz des Murmelkönigs aus der Zeit seit dem Treffer

**Files:**
- Modify: `src/core/boss.ts` (Feld `flash: number`: beim Treffer auf `BOSS_FLASH` setzen, jeden Schritt herunterzählen, beim Respawn 0), `src/render/world-view.ts` (Blitz aus `boss.flash > 0` statt aus `invuln`)
- Test: `src/core/boss.test.ts`

**Interfaces:**
- Produces: `BossState.flash`, `BOSS_FLASH` exportiert aus `boss.ts`. Die Konstante zieht aus world-view in den Kern um, falls sie dort liegt.

- [ ] **Step 1: Write the failing test.** Früher Treffer (Benommenheit t ≤ 0,1 s, also `invuln` ≈ 1,1 s): `flash > 0` genau für `BOSS_FLASH` (±1 Schritt), danach 0, während `invuln` weiterläuft.
- [ ] **Step 2: Run** `npx vitest run src/core/boss.test.ts`. Expected: FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS
- [ ] **Step 5: Commit** `Murmelkönig: Trefferblitz nur kurz`
