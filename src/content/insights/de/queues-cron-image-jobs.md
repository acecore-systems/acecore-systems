---
title: Bildgenerierung mit Cloudflare Queues und Cron einplanen. Design für den Fall, dass nach der letzten Abstimmung niemand mehr kommt
description: Wir bringen die Bildgenerierung, die allein durch Auslösen bei jeder Abstimmung nach Ablauf der Frist nicht läuft, mit regelmäßigen Prüfungen und einer Queue voran. Auch Duplikate bei gleichzeitigem Auslösen werden getestet.
date: "2026-12-31T11:30:00+09:00"
author: gui
image: /images/insights/covers/astro-ai-contact-chat-cover-v2.webp
tags:
  - Cloudflare Queues
  - Cron
  - Bildgenerierung
processFigure:
  eyebrow: Architekturdiagramm
  title: Generierungspfad aus Zeit und Abstimmung
  steps:
    - title: Abstimmung und Zeitablauf
      description: Dieselbe Prüffunktion aufrufen
      icon: i-lucide-inbox
    - title: Generierungs-Ledger
      description: Über Kandidat und Generation eindeutig identifizieren
      icon: i-lucide-settings
    - title: Consumer-Seite der Queue
      description: Wenn bereits abgeschlossen, beenden
      icon: i-lucide-check
---

Wenn bei jeder Stimmabgabe geprüft wird, ob seit der Veröffentlichung 1 Woche vergangen ist, hilft das nicht, wenn am 6. Tag die letzte 1 Stimme eingeht – danach prüft niemand mehr. Für Verarbeitung, deren Bedingungen sich mit der verstrichenen Zeit ändern, ist auch ein Auslösen durch die Uhr erforderlich.

Wer einen Worker erstellt, der per Abstimmung das Ziel für die Generierung auswählt, kombiniert zeitgesteuertes Auslösen mit dem Erwerb der Ausführungsberechtigung, die doppelter Zustellung standhält.

Überprüft am 21. 12. 2026

## Wenn Abstimmung und Cron gleichzeitig die Bedingung erfüllen

Setzen wir die üblicherweise erforderliche Stimmenzahl auf fiktive 5 Stimmen und ermöglichen wir die Generierung nach 24 Stunden mit 5 Stimmen oder nach 168 Stunden mit 1 Stimme. Würde der Auslöser in den Job-Schlüssel aufgenommen, würden Abstimmung und Cron getrennte Generierungen anfordern.

Speichern Sie den folgenden Code mit Python 3.13 in `example.py` und führen Sie `python example.py` aus.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE job(candidate, generation, state, PRIMARY KEY(candidate,generation))")
def schedule(age, votes):
    if not ((age >= 24 and votes >= 5) or (age >= 168 and votes >= 1)):
        return 0
    return db.execute("INSERT OR IGNORE INTO job VALUES('a',2,'ready')").rowcount
print([schedule(h,v) for h,v in [(144,1),(168,0),(168,1),(168,2)]])
def claim():
    return db.execute("""UPDATE job SET state='running'
        WHERE candidate='a' AND generation=2 AND state='ready'""").rowcount
assert [claim(),claim()] == [1,0]
print(db.execute("SELECT * FROM job").fetchall())
```

Ausführungsergebnis

```text
[0, 0, 1, 0]
[('a', 2, 'running')]
```

Allein das Vorrücken der Uhr bewirkt ohne gültige Stimmen nichts. Mit 1 Stimme wird 1 Eintrag registriert; beim 2. Mal derselben Generation sind es 0 Einträge. Bei der Umstellung im Produktivbetrieb prüften wir Generierung und Veröffentlichung von 44 Bildern, und bei dieser Verarbeitung gab es keine doppelten Generierungen.

Zur Überprüfung der Spezifikation nutzen wir [die Zustellgarantie von Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).

## Die Lücke nach der Übergabe an die Queue schließen

Auch zwischen der Registrierung im Ledger und dem Versand an die Queue kann es zu einem Ausfall kommen. Stellen Sie sicher, dass nicht gesendete Zeilen regelmäßig erfasst werden, und übergeben Sie der Queue Kandidat und Generation. Doppelte Zustellungen werden durch bedingte Updates auf Empfängerseite abgefangen.

Im Beispiel lässt sich nach einem Absturz im Zustand running nicht wieder aufnehmen. Im Produktivbetrieb sollten Sie daher Startzeitpunkt und externe Anfrage-ID mitprotokollieren und nach einer gewissen Zeit beim Ziel der Generierung nachfragen. So vermeiden Sie, erneut eine kostenpflichtige Anfrage zu stellen, obwohl das Bild bereits fertiggestellt ist.

Siehe auch [die Wiederholungsversuche von Cloudflare Queues](https://developers.cloudflare.com/queues/configuration/batching-retries/).

## Einen Fall erzeugen, in dem der Worker vor der Protokollierung eines erfolgreichen Versands abstürzt

Mit Wrangler versehen Sie D1 als DB, fügen JOBS als Binding für den Producer von Queues hinzu und registrieren einen Consumer für dieselbe Queue. Für triggers.crons setzen Sie beispielsweise ["*/5 * * * *"]. Das folgende Array vertritt die Queue, und due gibt die Sekunden an, die 7 Tage nach der Veröffentlichung entsprechen.

Die Spezifikation der verwendeten Funktionen finden Sie unter [Konfiguration von Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) und [Senden und Empfangen bei Queues](https://developers.cloudflare.com/queues/get-started/).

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
    "CREATE TABLE job(id TEXT,gen INTEGER,due INTEGER,state TEXT,PRIMARY KEY(id,gen))",
  ).run();
  await sql("INSERT INTO job VALUES('A',2,10,'ready')").run();
  const queue = [];
  async function scan(now, send, crash = false) {
    const { results } = await sql(
      "SELECT id,gen FROM job WHERE due<=? AND state='ready' LIMIT 20",
    )
      .bind(now)
      .all();
    for (const j of results) {
      await send(j);
      if (crash) return;
      await sql(
        "UPDATE job SET state='queued' WHERE id=? AND gen=? AND state='ready'",
      )
        .bind(j.id, j.gen)
        .run();
    }
  }
  async function claim(j) {
    const r = await sql(
      "UPDATE job SET state='running' WHERE id=? AND gen=? AND state IN ('ready','queued')",
    )
      .bind(j.id, j.gen)
      .run();
    return r.meta.changes;
  }
  const send = (j) => queue.push(j);
  await scan(9, send);
  assert.equal(queue.length, 0);
  await scan(10, send, true);
  await scan(11, send);
  const wins = await Promise.all(queue.map(claim));
  assert.equal(
    wins.reduce((a, b) => a + b),
    1,
  );
  console.log("messages", queue.length, "claims", wins.filter(Boolean).length);
} finally {
  await mf.dispose();
}
```

Verifizierungsergebnis

```text
messages 2 claims 1
```

Diese 2 Nachrichten sind simulierte Nachrichten in einem Array. Mit `Promise.all` starten Sie parallel die Abrufverarbeitung für 2 Nachrichten, und nur bei 1 Nachricht war das bedingte Update erfolgreich. Die tatsächliche Zustellreihenfolge von Queues und die Zeit bis zur erneuten Zustellung haben wir nicht gemessen. Wenn Sie versuchsweise das 3. Argument von `scan(10, send, true)` auf `false` setzen, bleibt der Eintrag als gesendet bestehen, sodass er beim nächsten Durchlauf nicht erneut gesendet wird.

Aus scheduled wird scan(Math.floor(event.scheduledTime/1000), j => env.JOBS.send(j)) aufgerufen. In der Queue wird für jeden message.body ein Claim ausgeführt, und nur die Verarbeitung, bei der 1 Zeile geändert wurde, wird an die Generierung weitergeleitet. Auch wenn eine Nachricht zuerst zugestellt wird, kann sie aus dem Status ready abgerufen werden und wird durch ein nachfolgendes queued-Update nicht zurückgesetzt. Beim Generationswechsel werden wartende Zeilen der alten Generation storniert. Überggeben Sie dieselbe id und gen an die Generierungsanfrage und belassen Sie den Eintrag als wartend auf Rückfrage, wenn die Antwort unbekannt ist.
