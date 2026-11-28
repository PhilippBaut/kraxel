# Eiswelt: Regeln für den Levelbau

Die Messwerte stammen aus der Schluss-Review von M3 Schritt 1. Sie wurden in einer Simulation mit `stepGame` und `DEFAULT_TUNING` bei 60 Hz ermittelt. Diese Regeln gelten für alle Level der Welt 2 und für den Übungsplatz Eis. Die Level-Tests sollen sie absichern.

## Bremswege auf Eis (ohne Steigeisen)

In Klammern steht der Wert auf Fels.

| Lage | Weg | Zeit |
|---|---|---|
| Loslassen aus vollem Rennen | 6,6 Kacheln | 1,42 s (Fels: 0,72 Kacheln, 0,18 s) |
| Loslassen aus Gehen | 2,6 Kacheln | 0,90 s (Fels: 0,27 Kacheln) |
| Gegenlenken aus Rennen bis Stillstand | 3,4 Kacheln | 0,73 s |
| Gegenlenken aus Gehen bis Stillstand | 1,3 Kacheln | 0,47 s |
| Springen und zurückhalten (bester Bremsweg) | 1,5 Kacheln | 0,35 s |
| Wandsprung, Landung auf Eis ohne Eingabe | rutscht 5,7 Kacheln | |
| Hochhieven auf eine Eiskante | rutscht ca. 1 Kachel | |

Das Beschleunigen bis zum Rennen dauert auf Eis wie auf Fels 1,0 s, weil der Renn-Anlauf überwiegt. Bis zum Gehtempo braucht es auf Eis 0,53 s.

## Sicht

- **Hochkant (256 px):** Mit dem Kamera-Vorlauf sieht man etwa 9,7 Kacheln vor Kraxel. Taucht eine Grube am Bildrand auf, während Kraxel rennt, bleiben 3,1 Kacheln (0,33 s) zum Loslassen oder 6,3 Kacheln (0,66 s) zum Gegenlenken.
- **Regel:** Eine Grube darf nicht erst am Bildrand sichtbar werden, wenn davor eine lange Eis-Anlaufstrecke liegt. Vor einer Grube am Ende einer Eisfläche braucht es entweder eine kürzere Eisfläche (≤ 6 Kacheln), oder die Grube muss schon vor dem Anlauf zu sehen sein, etwa über eine Stufe, eine Plattform oder einen Abhang.
- **Quer:** Man sieht etwa 17,7 Kacheln voraus, das ist bequem.

## Eiskanten

Kraxels Fußmitte über Luft heißt, dass für ihn kein Eis mehr gilt. Die letzten Pixel vor einer Eiskante bremsen deshalb wie Fels. Wer langsam rutscht, bleibt an der Kante stehen. Das ist eine bewusste Gnade und durch einen Test festgelegt.

## Kraxelwände und Steigeisen

| Wandhöhe | ohne Steigeisen | mit Steigeisen |
|---|---|---|
| 6 Kacheln | immer | immer |
| 7 Kacheln | mit gut abgepasstem Anlauf | immer |
| 8 Kacheln | nie | immer |
| 9 Kacheln | nie | mit gut abgepasstem Anlauf |
| 10 Kacheln | nie | nie |

- Eine Wand, die nur mit Steigeisen zu schaffen sein soll, ist **8 Kacheln** hoch.
- Ein Respawn am Steinmännchen nimmt Helm und Spezial-Item. Die T-Kiste gibt erst den Helm. Deshalb braucht jede Pflicht-Steigeisenwand zwischen jedem Start- bzw. Steinmännchen-Punkt und ihrer T-Kiste eine H-Kiste (oder eine zweite T-Kiste). Sonst gibt es eine Sackgasse.
- Optionale Steigeisenwände, etwa zu Edelweiß oder Abkürzungen, brauchen das nicht.
