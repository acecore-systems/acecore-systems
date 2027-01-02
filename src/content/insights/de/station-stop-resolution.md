---
title: "„Bahnhof Funabashi“: Weit entfernte Bushaltestellen mischen sich ein. Wie weit sollten Stationsnamen in der Routensuche normalisiert werden?"
description: Anhand eines Beispiels, bei dem Bushaltestellen mit demselben Namen wie eine Station in einer Routensuche auftauchen, stellt dieser Artikel JavaScript vor, das Kandidaten unter Berücksichtigung von Zeichenbreite, Liniennamen und Verkehrsart eingrenzt.
date: "2027-01-01T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-seo-and-structured-data-cover-v2.webp
tags:
  - Routensuche
  - Unicode
  - JavaScript
processFigure:
  eyebrow: Strukturdiagramm
  title: Ablauf von der Sucheingabe zur Stationsauswahl
  steps:
    - title: Suchfeld
      description: Leerzeichen und Zeichenbreite bereinigen
      icon: i-lucide-inbox
    - title: Kandidaten eingrenzen
      description: Verkehrsart und Namen abgleichen
      icon: i-lucide-settings
    - title: Stationsgruppe
      description: Eindeutig auswählen, sonst zur Auswahl anzeigen
      icon: i-lucide-check
---

Wenn man nach „JR Bahnhof Funabashi“ sucht, wird auch eine Bushaltestelle namens „Funabashi“ in einer anderen Region als Kandidat angezeigt. Entfernt man „Bahnhof“ vor der Suche, geht sogar der Hinweis verloren, dass der Nutzer die Eisenbahn angegeben hat.

Wer die Kandidatenauswahl für Stationsnamen implementiert, erstellt eine Logik, die Stationen mit gleichem Namen beibehält und sie nach Nähe zum aktuellen Standort sortiert.

Geprüft am: 2026-12-21

## Entscheiden, welche Informationen vor der Normalisierung erhalten bleiben

Die folgende Tabelle ist ein fiktiver Index. Datensätze derselben Station, die nach Linie getrennt sind, werden über eine Gruppen-ID zusammengefasst. Stationen mit gleichem Namen in anderen Regionen bleiben dagegen unter verschiedenen IDs erhalten. Dies ist ein vereinfachtes Beispiel, das nur das JR-Präfix behandelt.

Dies ist ein Ausführungsbeispiel mit Node.js 24. Speichern Sie den folgenden Code in `example.mjs` und führen Sie `node example.mjs` aus.

```javascript
import assert from "node:assert/strict";
const rows = [
  ["船橋", "rail", "R1", "JR"],
  ["船橋", "rail", "R1", "私鉄"],
  ["船橋", "bus", "B1", "市内"],
  ["船橋", "bus", "B2", "郊外"],
  ["中央", "rail", "R2", "JR"],
  ["中央", "rail", "R3", "JR"],
];
function search(raw) {
  let q = raw.normalize("NFKC").replace(/\s+/gu, "");
  const jr = q.startsWith("JR");
  const rail = jr || q.endsWith("駅");
  q = q.replace(/^JR/u, "").replace(/駅$/u, "");
  const hits = rows.filter(
    ([name, kind, id, op]) =>
      name === q && (!rail || kind === "rail") && (!jr || op === "JR"),
  );
  return [...new Set(hits.map((r) => r[2]))];
}
assert.deepEqual(search("ＪＲ　船橋駅"), ["R1"]);
for (const q of ["船橋", "船橋駅", "中央駅"])
  console.log(q, search(q).join(","));
```

Ausführungsergebnis

```text
船橋 R1,B1,B2
船橋駅 R1
中央駅 R2,R3
```

„Funabashi“ hat 3 Kandidaten, „Bahnhof Funabashi“ hat 1 Kandidaten und „Bahnhof Chūō“ hat allein für die Eisenbahn 2 Kandidaten. Lässt sich die Auswahl nicht auf einen Kandidaten eingrenzen, geben wir Region und Linie gemeinsam an. Der ursprüngliche Suchbegriff wird ebenfalls beibehalten, sodass die Nutzer bei einer erneuten Auswahl nicht zur Wiedereingabe aufgefordert werden.

Zur Überprüfung der Spezifikation verwenden wir [String-Normalisierung in JavaScript](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String/normalize).

## Beispiele aus echten Daten, die leicht übersehen werden

In einem Praxiseispiel verhinderten 2 gleichnamige Bushaltestellen in der Ferne die Identifizierung der Station. Da es in echten Daten auch Haltestellen gibt, deren offizieller Name selbst auf „Bahnhof“ endet, prüfen wir zuerst die exakte Übereinstimmung mit dem offiziellen Namen und ermöglichen die Auswahl der Verkehrsart auf dem Bildschirm.

NFKC wandelt mehr als nur die Zeichenbreite um. Statt das Original zu überschreiben, trennen wir die Suchspalten und wenden dieselben Regeln auf Eingabe und Index an. Auch bei der Bildung von Stationsgruppen sollte man sich nicht allein auf die Namensübereinstimmung verlassen.

Siehe auch [Unicode-Normalisierung in Python](https://docs.python.org/ja/3/library/unicodedata.html).

## Aktuellen Standort nur zum Sortieren von Kandidaten verwenden

Verwenden Sie die Kandidaten nach der Eingrenzung nach Namen und Verkehrsart. Die Gruppen-ID wird aus der Zuordnungstabelle der Stationen mit Umsteigemöglichkeit abgerufen. Die Koordinaten sind fiktive Werte zu Erklärungszwecken; Breiten- und Längengrad werden in Grad übergeben.

Mithilfe von [Duplikate mit Set entfernen](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Set) lässt sich die Spezifikation der verwendeten Funktion überprüfen.

Mit Node.js 24 speichern Sie den folgenden Code in `lab.mjs` und führen ihn mit `node lab.mjs` aus.

```javascript
import assert from "node:assert/strict";
const rows = [
  { group: "R2", stop: "a", lat: 35.01, lon: 140 },
  { group: "R2", stop: "b", lat: 35.02, lon: 140 },
  { group: "R3", stop: "c", lat: 35.3, lon: 140 },
];
function rank(hits, origin) {
  const groups = new Map();
  for (const h of hits) {
    const k = Math.PI / 180;
    const d = origin
      ? 6371000 *
        k *
        Math.hypot(
          h.lat - origin.lat,
          (h.lon - origin.lon) * Math.cos(origin.lat * k),
        )
      : null;
    const old = groups.get(h.group);
    if (!old || d < old.d) groups.set(h.group, { ...h, d });
  }
  return [...groups.values()].sort(
    (a, b) => a.d - b.d || a.group.localeCompare(b.group),
  );
}
const near = rank(rows, { lat: 35.29, lon: 140 });
assert.deepEqual(
  near.map((x) => x.group),
  ["R3", "R2"],
);
assert.equal(rank(rows, null).length, 2);
console.log(near.map((x) => [x.stop, Math.round(x.d)]));
```

Verifizierungsergebnis

```text
[ [ 'c', 1112 ], [ 'b', 30023 ] ]
```

Auch wenn R3 als Erstes angezeigt wird, bleibt R2 weiterhin bestehen. Für die bei R2 angezeigte Entfernung verwenden wir den näheren Bahnsteig b. Dabei handelt es sich um eine ungefähre Luftlinienentfernung für kurze Distanzen; die Gehzeit lässt sich daraus nicht ableiten. Ohne Standortinformationen wird keine Entfernung angezeigt; stattdessen werden Linienname sowie Stadt oder Gemeinde zur Auswahl ergänzt. Nach der Auswahl wird nicht die Anzeigezeichenfolge übergeben, sondern die ID aus der Zuordnungstabelle.
