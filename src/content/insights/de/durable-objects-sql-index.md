---
title: "Wenn Durable Objects SQL zu viele Zeilen liest: Den neuesten Verlauf pro Produkt über einen Index abrufen"
description: Wir vergleichen SQLite-Abfragepläne vor und nach dem Hinzufügen eines Indexes. Wir erklären, warum sich die Lesevorgänge mit synthetischen Daten für 477 Produkte reduziert haben und an welchen Stellen in Durable Objects gemessen wird.
date: "2026-12-23T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-performance-tuning-cover-v2.webp
tags:
  - Cloudflare
  - SQLite
  - Durable Objects
processFigure:
  eyebrow: Strukturdiagramm
  title: Synchronisierungsentscheidung pro Produkt
  steps:
    - title: Synchronisierung
      description: Eine Produkt-ID übergeben
      icon: i-lucide-inbox
    - title: Verlaufstabelle
      description: Suche nach Produkt-ID und laufender Nummer
      icon: i-lucide-settings
    - title: Übertragungsentscheidung
      description: Vergleich mit der jüngsten bestätigten Version
      icon: i-lucide-check
---

Wenn die minutlich laufende Produktsynchronisierung mit synthetischen Daten für 477 Produkte nachgestellt wird, übersteigt die Anzahl der bei der Verlaufssuche gelesenen Zeilen zehn Millionen Zeilen. Das liegt daran, dass bei jeder Prüfung pro Produkt, welche Version zuletzt gesendet wurde, der ständig wachsende bestätigte Verlauf erneut gelesen wurde.

Für Entwickler, die die Produktsynchronisierung mit Durable Objects mit SQLite-Backend betreiben. Wir führen dieselbe Suche 2 Mal auf dem lokalen Objekt aus und prüfen, ob sich die Anzahl der gelesenen Zeilen reduzieren lässt, ohne den Rückgabewert zu verändern.

Zuletzt überprüft am 2026-12-21

## Auch LIMIT 1 verringert die Anzahl der durchsuchten Zeilen nicht

Betrachten wir ein Hauptbuch, dessen laufende Nummern pro Produkt ansteigen. Gesucht ist der Wert, der zur höchsten laufenden Nummer eines Produkts gehört. Stellen Sie die Produkt-ID an den Anfang der Suchbedingung und danach den Sortierschlüssel. Prüfen wir zunächst lokal getrennt den zurückgegebenen Wert und den Abfrageplan.

Mit Python 3.13 speichern Sie den folgenden Code in `example.py` und führen Sie `python example.py` aus.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE log(item INTEGER, rev INTEGER, value TEXT)")
db.executemany("INSERT INTO log VALUES(?,?,?)",
               [(i, n, f"{i}-{n}") for n in range(40) for i in range(477)])
q = "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1"
def read():
    plan = db.execute("EXPLAIN QUERY PLAN " + q, (42,))
    print([row[3] for row in plan])
    return db.execute(q, (42,)).fetchone()
before = read()
db.execute("CREATE UNIQUE INDEX latest ON log(item, rev DESC)")
assert read() == before == ("42-39",)
assert db.execute(q, (999,)).fetchone() is None
print(before[0])
```

Ergebnis der Ausführung

```text
['SCAN log', 'USE TEMP B-TREE FOR ORDER BY']
['SEARCH log USING INDEX latest (item=?)']
42-39
```

Im ersten Plan erscheinen SCAN, nach der Erstellung SEARCH und der Indexname. In beiden Fällen lautet die Antwort 42-39. Da sich die Anzeigenamen der Pläne je nach SQLite-Version ändern, wird hier nur der Wert automatisch geprüft.

Verwenden Sie [SQLite-Abfragepläne](https://www.sqlite.org/eqp.html) zur Überprüfung der Spezifikation.

## Bevor Sie zu Durable Objects wechseln

Bei Objekten mit SQLite-Backend übergeben Sie dieselbe SELECT-Anweisung an ctx.storage.sql.exec und protokollieren den Wert rowsRead des Cursors. Messen Sie die Indexerstellung beim ersten Start und die Lesevorgänge im Normalbetrieb getrennt. Wenn Sie die Verarbeitung pro Produkt wiederholen, summieren Sie die Werte für 1 Durchlauf auf.

Im Folgenden finden Sie einen Auszug zur Einbettung. Er ist nicht in den obigen Ausführungsergebnissen enthalten.

```javascript
// SQLite バックエンドの Durable Object 内で、上と同じ表を使う例
const cursor = ctx.storage.sql.exec(
  "SELECT value FROM log WHERE item=? ORDER BY rev DESC LIMIT 1",
  itemId,
);
const row = cursor.toArray()[0];
console.log({ rowsRead: cursor.rowsRead, found: Boolean(row) });
```

In einem separaten Test mit Workerd, bei dem die Synchronisierung von 477 Produkten nachgestellt wurde, sank die Anzahl der Zeilen bei der Verlaufssuche von 10,011,276 auf 43,880 Zeilen. Die rund 99.56 % beziehen sich auf diese Suche. Das obige kleine Hauptbuch dient als Anschauungsmaterial zur Beobachtung des Abfrageplans und zeigt weder die Reduzierung der Kosten noch die Einsparungsrate in der gesamten Produktion.

Wenn in einem vorhandenen Hauptbuch dieselbe laufende Nummer doppelt vorkommt, schlägt die Erstellung eines eindeutigen Indexes fehl. Bei einem Hauptbuch, das nur Zeitstempel enthält, wählen Sie zuerst eine ID, die die Reihenfolge bei gleichem Zeitpunkt bestimmt.

Siehe auch [SQLite-Speicher-API von Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Messen der Zeilenzahl mit einem echten Durable Object

Als Nächstes erstellen wir ein Objekt und messen an derselben Instanz vor und nach der Indexerstellung. Für die lokale Ausführung starten wir jedes Mal mit einem leeren Bereich. Da das Paar aus Produkt-ID und laufender Nummer eindeutig sein soll, prüfen Sie vor der Migration mit GROUP BY item, rev HAVING COUNT(*) > 1, ob Duplikate vorhanden sind.

Unter [Erstellung von Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/) können Sie die Spezifikation der verwendeten Funktionen überprüfen.

Führen Sie in einem leeren Ordner der Reihe nach `npm init -y` und `npm install --save-exact miniflare@4.20260722.0` aus. Speichern Sie mit Node.js 24 den folgenden Code in `lab.mjs` und starten Sie die lokale Umgebung mit `node lab.mjs`. Eine Bereitstellung auf Cloudflare ist nicht erforderlich.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  compatibilityDate: "2025-06-01",
  durableObjects: { LOG: { className: "Log", useSQLite: true } },
  script: `
    export class Log {
      constructor(ctx) { this.sql = ctx.storage.sql; }
      async fetch() {
        const sql = this.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS log(item INTEGER,rev INTEGER)");
        if (!sql.exec("SELECT 1 FROM log LIMIT 1").toArray().length) {
          for (let i=0;i<1000;i++)
            sql.exec("INSERT INTO log VALUES (?,?)",i%50,Math.floor(i/50));
        }
        function measure() {
          const c = sql.exec("SELECT rev FROM log WHERE item=? ORDER BY rev DESC LIMIT 1", 7);
          const rev = c.toArray()[0].rev;
          return {rev,read:c.rowsRead};
        }
        const before = measure();
        sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS latest ON log(item,rev DESC)");
        return Response.json([before,measure()]);
      }
    }
    export default {fetch(req,env) {
      return env.LOG.get(env.LOG.idFromName("trial")).fetch(req);
    }}`,
});
try {
  const [a, b] = await (await mf.dispatchFetch("https://local.test/")).json();
  assert.equal(a.rev, 19);
  assert.equal(b.rev, a.rev);
  assert.ok(b.read < a.read);
  console.log(a.rev, a.read, b.read);
} finally {
  await mf.dispose();
}
```

Prüfergebnis

```text
19 1020 1
```

Die Ausgabe zeigt die neueste laufende Nummer, die Zeilenzahl ohne Index und die Zeilenzahl mit Index. Wenn Sie dasselbe Objekt ein zweites Mal verwenden, ist der Index bereits vorhanden, und Sie können den Umfang der Verbesserung nicht vergleichen. Beenden Sie den Messprozess und erstellen Sie ihn neu. In der Produktion sollten Sie die Tabellenerstellung und das Einfügen der Anfangsdaten aus der Anfrageverarbeitung herausnehmen und zunächst an einem Objekt sowohl die Schreibzeit als auch die Lesevorgänge vergleichen.

Verwandter Artikel: [Synchronisierung von Suchdaten](/insights/cloudflare-vectorize-safe-implementation/)
