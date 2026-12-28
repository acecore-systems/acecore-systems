---
title: "Keine alten Artikel in den Vectorize-Suchergebnissen: Abgleich mit der veröffentlichten Version in D1"
description: Anhand kleiner Daten wird getestet, wie sich Vectorize-Kandidaten gegen das öffentliche Verzeichnis in D1 abgleichen lassen, um zurückgezogene Artikel und Ausschnitte alter Versionen zu entfernen.
date: "2026-12-28T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-cloudflare-site-architecture-cover-v2.webp
tags:
  - Vectorize
  - Cloudflare D1
  - Website-Suche
processFigure:
  eyebrow: Architekturdiagramm
  title: Vom Suchkandidaten zum veröffentlichten Ergebnis
  steps:
    - title: Index
      description: Gibt IDs mit Versionsnummern zurück
      icon: i-lucide-inbox
    - title: Öffentliches Verzeichnis
      description: Abgleich über Dokument-ID und Version
      icon: i-lucide-settings
    - title: Suchoberfläche
      description: Zeigt nur veröffentlichte Texte an
      icon: i-lucide-check
---

Kurz nachdem ein Artikel auf nicht öffentlich gestellt wurde, kann ein früherer Ausschnitt weiterhin in den Suchergebnissen erscheinen. In Architekturen, in denen Suchindex und Veröffentlichungseinstellungen getrennt aktualisiert werden, werden Suchanfragen auch während der Wartezeit auf die Aktualisierung des Index ausgeführt.

Wer die Artikelsuche mit Vectorize erstellt, implementiert eine Verarbeitung, die nicht öffentliche Artikel und alte Versionen entfernt und dabei die Suchreihenfolge beibehält.

Geprüft am 21. 12. 2026

## Beispiel, bei dem trotz übereinstimmender Anzahl eine alte ID ausgewählt wird

Wir verwenden Artikel-ID und Versionsnummer als Paar. Der Index gibt nur die Kandidaten-IDs zurück; die anzuzeigenden Texte werden nach dem Abgleich aus dem öffentlichen Verzeichnis abgerufen. Im folgenden Beispiel gibt es jeweils 3 Einträge, tatsächlich angezeigt werden kann jedoch nur 1.

Speichern Sie den folgenden Code mit Python 3.13 in `example.py` und führen Sie `python example.py` aus.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE live(doc TEXT PRIMARY KEY,rev INT,title TEXT)")
db.executemany("INSERT INTO live VALUES(?,?,?)",
               [("a",2,"改訂後"),("b",1,"手順"),("d",1,"新着")])
hits = [("a",1), ("c",1), ("b",1)]
expected = set(db.execute("SELECT doc,rev FROM live"))
print("missing", sorted(expected-set(hits)))
print("stale", sorted(set(hits)-expected))
def show():
    return [title for key in hits for title, in db.execute(
        "SELECT title FROM live WHERE doc=? AND rev=?", key)]
assert show() == ["手順"]
db.execute("DELETE FROM live WHERE doc='b'")
assert show() == []
print("after removal", show())
```

Ausführungsergebnis

```text
missing [('a', 2), ('d', 1)]
stale [('a', 1), ('c', 1)]
after removal []
```

Die alte Version von a und das nicht öffentliche c werden ausgeschlossen, und nachdem b zurückgezogen wurde, bleibt das Ergebnis leer. Es bringt nichts, einen alten Titel zu verbergen, aber den Ausschnitt aus dem Index unverändert zurückzugeben. Wenden Sie denselben Abgleich auch auf Hervorhebungen und Vorschläge an.

Verwenden Sie [die Metadatenfilterung von Vectorize](https://developers.cloudflare.com/vectorize/reference/metadata-filtering/), um die Spezifikation zu prüfen.

## Kandidatenabgleich und Abgleich des gesamten Index trennen

Bei der Prüfung des Gesamtbestands haben wir die 883 Einträge aus der öffentlichen Datenbank D1 mit den dedizierten Index-IDs abgeglichen und 2 alte Versionen aus den Suchergebnissen ausgeschlossen. Die oben genannte Mengen-Differenz lässt sich nur nutzen, wenn alle IDs vorliegen. Aus den wenigen Top-Ergebnissen einer Ähnlichkeitssuche allein lässt sich nicht schließen, dass die übrigen Einträge nicht registriert sind.

In der Produktion werden Kandidaten gebündelt abgefragt und in ihre ursprüngliche Reihenfolge zurücksortiert. Eine Vorfilterung über Metadaten reduziert unnötige Abrufe, doch wenn auch die Zeit unmittelbar nach der Aufhebung der Veröffentlichung berücksichtigt werden soll, ist auf der Auslieferungsseite eine Prüfung der Veröffentlichungsfreigabe erforderlich. Wenn kein Abgleich möglich ist, wird kein alter Text zurückgegeben und die Suche vorübergehend pausiert.

Siehe auch [Abfragen und Batch-Ausführung in D1](https://developers.cloudflare.com/d1/worker-api/d1-database/).

## Suchergebnisse in einer einzigen SQL-Abfrage mit den veröffentlichten Daten abgleichen

Wir legen die Index-ID als Kombination aus Artikel und Version fest. Gehen Sie davon aus, dass das Array übergeben wird, das im Worker mit const { matches } = await env.INDEX.query(embedding, { topK: 8 }) erhalten wurde. Für die Embeddings wird dasselbe Modell wie bei der Registrierung verwendet. Im Folgenden fixieren wir nur diese Antwort und bereiten eine dedizierte Tabelle für öffentliche Daten in der lokalen Instanz von D1 vor.

Die Spezifikationen der verwendeten Funktionen finden Sie in [der Ersteinrichtung von Vectorize](https://developers.cloudflare.com/vectorize/get-started/intro/) und in [den Platzhaltern für D1](https://developers.cloudflare.com/d1/worker-api/prepared-statements/).

Führen Sie in einem leeren Ordner nacheinander `npm init -y` und `npm install --save-exact miniflare@4.20260722.0` aus. Speichern Sie den folgenden Code mit Node.js 24 in `lab.mjs` und starten Sie die lokale Umgebung mit `node lab.mjs`. Eine Bereitstellung bei Cloudflare ist nicht erforderlich.

```javascript
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  compatibilityDate: "2025-06-01",
  d1Databases: ["DB"],
});
try {
  const db = await mf.getD1Database("DB");
  const sql = (text) => db.prepare(text);
  await sql(
    "CREATE TABLE live(doc TEXT PRIMARY KEY, vector_id TEXT UNIQUE, title TEXT)",
  ).run();
  await sql("INSERT INTO live VALUES('a','a:2','A'),('b','b:1','B')").run();
  async function hydrate(matches) {
    const ids = [...new Set(matches.map((m) => m.id))];
    if (!ids.length) return [];
    const marks = ids.map(() => "?").join(",");
    const { results } = await sql(
      "SELECT vector_id,title FROM live WHERE vector_id IN (" + marks + ")",
    )
      .bind(...ids)
      .all();
    const lookup = new Map(results.map((r) => [r.vector_id, r.title]));
    return ids.filter((id) => lookup.has(id)).map((id) => lookup.get(id));
  }
  const hits = ["c:1", "b:1", "a:1", "b:1", "a:2"].map((id) => ({ id }));
  assert.deepEqual(await hydrate(hits), ["B", "A"]);
  await sql("DELETE FROM live WHERE doc='b'").run();
  assert.deepEqual(await hydrate([]), []);
  console.log(await hydrate(hits));
} finally {
  await mf.dispose();
}
```

Verifizierungsergebnis

```text
[ 'A' ]
```

B verschwindet, und nur A bleibt übrig. Verlassen Sie sich nicht auf die Rückgabereihenfolge der IN-Klausel, sondern bauen Sie das Ergebnis anhand der Reihenfolge der Kandidaten zusammen. Die öffentliche Tabelle wird zuerst ersetzt; das Design erlaubt Auslassungen in den Suchergebnissen, bis die neue Version im Index registriert ist. Bei einer Aufhebung der Veröffentlichung wird auch der Such-Cache verworfen. Bei nur für Mitglieder zugänglichen Inhalten trennen Sie diese von der öffentlichen Tabelle und fügen Sie die Leseberechtigung als Bedingung zur SQL-Abfrage hinzu.

Verwandte Artikel: [Einführung in die Vectorize-Suche](/insights/cloudflare-vectorize-implementation-guide/)
