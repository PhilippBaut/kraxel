# Kraxel – Meilenstein 3: Eiswelt komplett (Design)

Stand: 28.11.2026. Der Repo-Inhaber sagte nach Meilenstein 2, Schritt 4: „es passt, einfach weiter Level bauen, ohne Ende, weiter weiter weiter“. Damit verzichtet er auf die kurze Abstimmung je Welt aus dem Gesamtdesign (§9). Alle Festlegungen hier sind deshalb **[Festlegung des Bauenden]**. Sie folgen dem Gesamtdesign `2026-11-23-kraxel-design.md` (§5.4 Steigeisen, §5.7 Pinguine, §5.8 Eislandschaft, §6 Paletten) und den Mustern aus Meilenstein 2.

## 1. Absicht

Welt 2 ist die Eislandschaft. Sie bringt vier neue Level, eine Festung mit eigenem Zwischengegner und ein neues Spezial-Item. Die Zielgruppe sind erfahrene Plattformspieler. Die Eiswelt soll sich also wirklich anders spielen als die Graswelt und nicht nur anders aussehen. Rutschen, brechendes Eis und Eiszapfen verlangen Timing und Bremswege.

**Ziele**
- Rutschiges Eis als Boden, dazu Steigeisen als Gegenmittel.
- Dünnes Eis, das unter Kraxel bricht.
- Eiszapfen, die von der Decke fallen.
- Eiswasser als tödlicher Grubeninhalt.
- Ein neuer Gegner, der Rutschpinguin.
- Weltkarte 2, erreichbar über einen Pass von Weltkarte 1.
- Level 2-1 bis 2-4 und die Festung 2-F „Frostburg“ mit dem Frostbock.

**Nicht-Ziele**
- Musik. Sie bleibt Meilenstein 2, Schritt 5, und kommt nach der Eiswelt für beide Welten zusammen.
- Geheimlevel.
- Weitere Welten.

**Anti-Ziele**
- Nichts, das an Nintendo erinnert, auch nicht an Eiswelten bekannter Spiele.
- Eis darf nicht unfair sein: kein Rutschen in eine Grube, ohne dass man den Bremsweg sehen und planen kann.

## 2. Neue Spielelemente

### 2.1 Eis (Zeichen `I`)
- Eis ist ein fester Block wie `#`, nur rutschig, wenn Kraxel darauf steht.
- Auf Eis gelten diese Werte für Kraxel:
  - `groundAccel` ×0,3
  - `groundDecel` ×0,12
  - `skidDecel` ×0,15
- Geh- und Renntempo, Sprünge, Wandsprung und Kraxeln bleiben gleich. Die Bewegungswerte der Graswelt ändern sich nicht.
- Maßgeblich ist die Kachel unter Kraxels Fußmitte. Steht er halb auf Eis und halb auf Fels, entscheidet die Mitte.
- Gegner rutschen nicht.

### 2.2 Steigeisen (Kiste `T`)
- `T` ist eine Item-Kiste wie `J`: Hat Kraxel keinen Helm, gibt sie den Helm, sonst die Steigeisen.
- Die Steigeisen sind ein Spezial-Item wie die Schleuder: Ein neues ersetzt das alte, und ein Treffer nimmt sie vor dem Helm.
- Wirkung:
  - Auf Eis rutscht Kraxel nicht, es gelten die normalen Werte.
  - Kraxeln reicht doppelt so hoch, also `climbBudget` ×2.
- Kein Aktionsknopf.
- Kraxel trägt die Steigeisen sichtbar an den Stiefeln. Im HUD steht ein Steigeisen-Symbol an der Stelle des Schleuder-Symbols.
- Die Steigeisen werden wie Helm und Schleuder über Level hinweg mitgenommen.

### 2.3 Dünnes Eis (Zeichen `D`)
- Dünnes Eis ist ein fester Block, auf dem man stehen kann, und selbst nicht rutschig.
- Steht Kraxel darauf, bekommt es Risse. Nach insgesamt 0,5 s Stehen bricht es: Die Kachel verschwindet in Splittern, und Kraxel fällt.
- Die Risse werden in 3 Stufen gezeichnet.
- Springt man vorher ab, bleibt der Fortschritt stehen und läuft beim nächsten Betreten weiter. Er wird nicht zurückgesetzt.
- Nach Tod oder Respawn ist alles dünne Eis wieder heil.
- Von unten angestoßen bricht es nicht.
- Gegner brechen es nicht.
- Events: `iceCrack {cx, cy, stage}`, `iceBreak {cx, cy}`.

### 2.4 Eiszapfen
- In Welt 2 ist `R` ein Eiszapfen statt eines Brockens: gleiche Regeln, gleiche Events, eigenes Aussehen (schmal, hellblau) und eigener Klang.
- Gezeichnet wird nach `level.world`.

### 2.5 Eiswasser
- `W` in Welt 2 sieht aus wie Eiswasser (Palette `pit: 'ice'`). Es ist tödlich wie Bachwasser.
- Grubenschatten und Wasseroberfläche nehmen die Farben der Welt.

### 2.6 Rutschpinguin (Zeichen `p`)
- Größe 16×16. Er watschelt langsam (24 px/s) und dreht an Wänden um. An Kanten dreht er ebenfalls um, anders als der Käfer, damit er auf seinem Eisstück bleibt.
- Ist Kraxel waagerecht höchstens 6 Kacheln entfernt und senkrecht höchstens 1 Kachel versetzt, legt sich der Pinguin auf den Bauch. Nach 0,3 s Ansatz rutscht er mit 150 px/s in Kraxels Richtung.
- Beim Rutschen dreht er an Wänden um und rutscht über Kanten hinaus, fällt also. Nach 2,0 s Rutschen steht er wieder auf und watschelt weiter.
- Draufspringen und Stampfen besiegen ihn, im Watscheln wie im Rutschen. Seitliche Berührung ist ein Treffer. Kiesel und Enzian besiegen ihn.
- Ein rutschender Pinguin besiegt Käfer und Schnecken, die er trifft. Klein, aber fein.
- Aussehen: ein eigener rundlicher Alpenpinguin mit Bommelmütze. Keine Anlehnung an bekannte Spielfiguren.

## 3. Weltkarte 2 und der Pass

- Auf Karte 1 wird der Platzhalter „FORTSETZUNG FOLGT“ zu einem **Pass** (`kind: 'gate'`, Name „ZUM EISPASS“). Er öffnet sich wie bisher durch den normalen Ausgang von 1-F.
- Betreten (Sprung oder zweites Tippen wie bei einem Level) wechselt auf Karte 2. Kraxel steht dort am Gegen-Pass „ZUR ALMWIESE“, und dieser führt zurück auf Karte 1.
- Karte 2 ist 16×12 Kacheln mit Schnee, Tannen, Eisfelsen und einem gefrorenen See. Punkte:
  - Pass
  - 2-1 „VERSCHNEITE ALM“
  - 2-2 „EISFALL“, mit geheimem Ausgang G
  - 2-3 „GLETSCHERSPALTE“
  - 2-4 „FROSTGRAT“
  - 2-F „FROSTBURG“
  - Platzhalter „FORTSETZUNG FOLGT“
- Der geheime Ausgang von 2-2 öffnet eine Abkürzung zu 2-4, an 2-3 vorbei. Bei 1-3 war es eine Abkürzung zur Festung. So bleibt es abwechslungsreich.
- Das Band nach der ersten Festung von Welt 2 heißt „EISWELT GESCHAFFT!“. `worldCleared` erkennt es bereits allgemein.
- Gespeichert wird weiter in Speicherstand v2, ohne neues Format: Level-IDs sind weltweit eindeutig, und `lastNode` sagt, auf welcher Karte man steht. Unbekannte Punkte fallen auf den Start der Karte 1 zurück. Punkte, die nicht offen sind, fallen auf den Start ihrer eigenen Karte zurück. Ergänzt am 29.11. nach der Schluss-Review von Schritt 3.
- Karte 2 bekommt eigene Kartenkacheln in der Eispalette.

## 4. Level

Für jedes Level gelten dieselben Regeln wie in Welt 1:
- 3 Edelweiß, 1 Steinmännchen etwa in der Mitte, 1 Gipfelkreuz
- Tests für faire Sprünge, Landungen, Gegner und Kamera
- ein Lauf von P bis zum Ziel

Größe etwa 200–240 Kacheln.

| Level | Thema | Schwerpunkt |
|---|---|---|
| 2-1 Verschneite Alm | Einstieg ins Eis | kurze Eisflächen mit sichtbarem Bremsweg, erste Pinguine, Steigeisen-Kiste |
| 2-2 Eisfall | senkrechter Schwerpunkt | Kraxelwände (mit Steigeisen höher), Eiszapfen, versteckter Weg zum geheimen Gipfelkreuz |
| 2-3 Gletscherspalte | dünnes Eis über Eiswasser | Ketten aus dünnem Eis, Plattformen, Pinguine auf Eis |
| 2-4 Frostgrat | alles zusammen, schwer | lange Eisflächen an Abgründen, Eiszapfen-Gassen, Polster |

## 5. Festung 2-F „Frostburg“ mit Frostbock Ferdl

### Level
- `stil: burg`, in Welt 2 mit eisblauem Stein.
- Etwa 120 Kacheln plus Arena, Arena 16 breit.
- Eisböden, dünnes Eis, mindestens 4 Eiszapfen, keine Edelweiß, `S` direkt vor der Arena.
- Rechts der Arena 8 Spalten Mauer.
- Der Arenaboden ist aus Eis.

### Frostbock Ferdl
- Ein eigener Steinbock mit Eiszapfen-Hörnern, 32×32, Zeichen `Y`. Die Validierung für den Frostbock ist dieselbe wie für den Murmelkönig: Arena, keine Z, Kopffreiheit, Wände.
- Phasen:
  1. **Scharren:** 1,0 s am Platz. Er schaut zu Kraxel.
  2. **Ansturm:** Er rennt mit 6 Kacheln/s auf Kraxel zu, ohne zu bremsen, bis er an die Arenawand prallt.
  3. **Benommen:** 1,5 s mit Sternchen. Der Aufprall löst 2 Eiszapfen aus, die mit Vorwarnung an zufälligen Arena-Spalten fallen. Sie fallen nie direkt über ihm und nicht in seine Prallrichtung. Der Zufall ist fest gesät und deshalb im Test vorhersagbar.
  4. **Umdrehen:** 0,4 s, dann wieder Scharren.
- Treffer:
  - Ein Treffer zählt nur in „Benommen“, durch Draufspringen oder Stampfen.
  - Danach ist er unverwundbar bis zum Ende von „Benommen“, mindestens 0,8 s. Das ist dieselbe Regel wie beim Murmelkönig.
  - Nach jedem Treffer wird er schneller: Scharren −0,25 s, Ansturm +1,5 Kacheln/s.
  - Drei Treffer besiegen ihn.
- Berührung außerhalb von „Benommen“ kostet einen Treffer. Kiesel prallen ab. Der Enzian schützt Kraxel, besiegt den Frostbock aber nicht.
- Respawn setzt den Frostbock auf voll zurück.
- Kraxel weicht aus, indem er über ihn springt: Der Frostbock ist 2 Kacheln hoch, Kraxel springt 4. Auf dem Eisboden rutscht Kraxel ohne Steigeisen, und genau das ist die Herausforderung.
- Nach dem Sieg erscheint das Gipfelkreuz wie beim Murmelkönig, erst nach dem Liegen.
- Events: `bossCharge`, `bossBump`, `bossHit {hits}`, `bossDefeated`.
- Umsetzung: Der Frostbock ist ein zweiter Bosstyp neben dem Murmelkönig. Arena, Tür, Kamera, Gipfelkreuz und Respawn werden gemeinsam genutzt. Nur die Phasenlogik und die Grafik sind eigen.

## 6. Schritte

Nach jedem Schritt wird auf GitHub Pages veröffentlicht, damit der Repo-Inhaber jederzeit mitspielen kann. Der Prozess ist wie in Meilenstein 2: Plan, Umsetzung mit Reviews je Aufgabe, Schluss-Review, Push. Testhalte gibt es keine, auf Wunsch des Repo-Inhabers.

1. **Eis und Steigeisen:**
   - Eisphysik, Steigeisen-Kiste, Steigeisen am Körper und im HUD
   - Texturen pro Welt: Boot backt Welt 1 und 2, das Level wählt nach `world`
   - Übungsplatz-Abschnitt
   - mitgenommen aus M2: Trefferblitz des Murmelkönigs aus der Zeit seit dem Treffer statt aus `invuln`
2. **Dünnes Eis, Eiszapfen, Eiswasser, Rutschpinguin**, mit Übungsplatz-Abschnitt.
3. **Weltkarte 2 und Pass**, mit Platzhalter-Leveln 2-1 bis 2-F zum Durchlaufen.
4. **Level 2-1 und 2-2.**
5. **Level 2-3 und 2-4.**
6. **Frostburg mit Frostbock.**

Danach kommt die Musik aus M2, Schritt 5, für beide Welten.

## 7. Dem Bauenden überlassen
- Genaue Pixelgrafik und Klänge, sofern eigen.
- Feinwerte innerhalb der Angaben oben. Sie werden nach Rückmeldung angepasst.
- Konkreter Levelaufbau innerhalb der Regeln aus §4.
