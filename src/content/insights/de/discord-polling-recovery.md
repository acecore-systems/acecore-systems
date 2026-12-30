---
title: Wenn das Polling eines Discord-Bots stoppt, ab welcher Nachricht wird erneut gelesen?
description: Um auch bei einem Stopp während des Pollings keine Beiträge zu verlieren, werden Nachrichtenspeicherung und Abrufposition gleichzeitig aktualisiert und Fälle, in denen das Ergebnis einer Antwort unbekannt ist, getrennt behandelt.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: Strukturdiagramm
  title: Verwaltung von Polling-Position und Antworten
  steps:
    - title: Polling-Vorgang
      description: Von alt nach neu abrufen
      icon: i-lucide-inbox
    - title: Posteingang und Fortschritt
      description: In derselben Transaktion speichern
      icon: i-lucide-settings
    - title: Antwortverarbeitung
      description: Bei unbekannter Zustellung abgleichen
      icon: i-lucide-check
---

Der Bot hat 3 Beiträge am Stück abgerufen und ist bei Beitrag 2 stehen geblieben. Wenn er ab der ID des zuletzt gesehenen Beitrags 3 fortsetzt, werden weder Beitrag 2 noch Beitrag 3 verarbeitet. Legen wir fest, bis wohin das als „gelesen“ gilt.

Ein Entwickler eines Bots, der den Discord-Verlauf speichert, erstellt eine Abfragelogik, die auch dann keine Beiträge überspringt, wenn während eines Stillstands Beiträge über mehrere Seiten hinzugekommen sind.

Geprüft am 2026-12-21

## Vor dem Antworten einen Wiederaufnahmepunkt schaffen

Der Fortschritt wird erst weitergezählt, wenn abgerufene Inhalte lokal gespeichert werden konnten. Die Antwort übernimmt eine separate Verarbeitung. Hier beschränken wir uns auf einen Kanal und verwenden fortlaufende Nummern als fiktive Nachrichten-IDs.

Mit Python 3.13 speichern Sie den folgenden Code als `example.py` und führen `python example.py` aus.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(id INTEGER PRIMARY KEY, body TEXT, state TEXT);
CREATE TABLE cursor(last INTEGER);
INSERT INTO cursor VALUES(0);
""")
def poll(fail):
    last, = db.execute("SELECT last FROM cursor").fetchone()
    for i in range(last+1, 4):
        with db:
            db.execute("INSERT INTO inbox VALUES(?,?,'new')",(i,str(i)))
            if i == fail:
                raise InterruptedError
            db.execute("UPDATE cursor SET last=?", (i,))
try:
    poll(2)
except InterruptedError:
    print("resume after", db.execute("SELECT last FROM cursor").fetchone()[0])
poll(None)
db.execute("UPDATE inbox SET state='unknown' WHERE id=2")
poll(None)
queued = db.execute("SELECT id FROM inbox WHERE state='new' ORDER BY id").fetchall()
assert queued == [(1,), (3,)]
print("send", queued)
```

Ausführungsergebnis

```text
resume after 1
send [(1,), (3,)]
```

Wird beim Speichern von Beitrag 2 angehalten, werden sowohl das Einfügen in den Posteingang als auch der Fortschritt zurückgesetzt. Nach dem erneuten Lesen: Wird Beitrag 2, dessen Sendeergebnis unbekannt ist, von der automatischen Antwort ausgeschlossen, bleiben Beitrag 1 und Beitrag 3 übrig. Bei einer Konversation, in der die Reihenfolge wichtig ist, wird auch Beitrag 3 zurückgestellt.

Zur Überprüfung der Spezifikation verwenden wir [die Anfragelimits der Discord-API](https://docs.discord.com/developers/topics/rate-limits).

## Wiederholungsversuche beim Abrufen und Senden unterscheiden

In einem produktiven Bot überlappten sich GET-Anfragen, mit denen Antworten nachträglich abgerufen wurden, und durch den Statuscode 429 kam das Polling für etwa 10 Minuten zum Stillstand. Wir haben die Zahl der Abfragen reduziert und die Wiederholungsversuche bei GET so geändert, dass die vorgegebene Zeit abgewartet wird. Wenn die Antwort nach dem Senden einer Antwort abbricht, kann die Antwort bereits veröffentlicht worden sein. Vor dem Senden hinterlassen wir eine Markierung für „in Bearbeitung“ und gleichen diese Markierung beim Neustart mit dem Sendeverlauf ab.

In der Praxis sind IDs keine fortlaufenden Nummern. Halten Sie für jeden Kanal eine Abrufposition fest, überspringen Sie keine Seite dazwischen und speichern Sie abgerufene IDs unverändert.

Bitte beachten Sie auch [SQLite-Transaktionen](https://www.sqlite.org/lang_transaction.html).

## Von der neuesten Seite rückwärtsgehen und erst bestätigen, wenn die vorherige Grenze erreicht ist

Rufen Sie GET /channels/{channel.id}/messages zunächst ohne before auf und geben Sie ab der nächsten Seite die kleinste ID der Seite als before an. Im Test wurde 1 Seite auf 2 Beiträge reduziert. IDs werden bei der Kommunikation als Zeichenfolgen gespeichert und nur zum Vergleich in Python-Ganzzahlen umgewandelt.

Die Spezifikation der verwendeten Funktionen können Sie in [HTTP-Kommunikation mit urllib.request](https://docs.python.org/ja/3/library/urllib.request.html) überprüfen.

Speichern Sie den folgenden Code in einem leeren Arbeitsordner als `lab.py` und führen Sie mit Python 3.13 `python lab.py` aus.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(ch TEXT,id TEXT,PRIMARY KEY(ch,id));
CREATE TABLE cursor(ch TEXT PRIMARY KEY,last TEXT);
INSERT INTO cursor VALUES('a','10');
""")
def page(before):
    return [str(n) for n in (91,73,41,25,10,2) if before is None or n<before][:2]
def poll(ch,fail=False):
    last = int(db.execute("SELECT last FROM cursor WHERE ch=?",(ch,)).fetchone()[0])
    before = None
    high = last
    while ids := page(before):
        low = min(map(int,ids))
        if before is not None and low >= before: raise ValueError("cursor")
        high = max(high,*map(int,ids))
        with db:
            db.executemany("INSERT OR IGNORE INTO inbox VALUES(?,?)",
                           [(ch,i) for i in ids if int(i)>last])
        if fail: return
        if low <= last: break
        before = low
    with db:
        db.execute("UPDATE cursor SET last=? WHERE ch=?",(str(high),ch))
poll("a",True)
assert db.execute("SELECT last FROM cursor").fetchone()[0]=="10"
poll("a")
ids = sorted(int(i) for i, in db.execute("SELECT id FROM inbox"))
assert ids == [25,41,73,91]
print(ids)
```

Verifizierungsergebnis

```text
[25, 41, 73, 91]
```

Selbst wenn auf Seite 1 gestoppt wird, bleibt die vorherige Position 10 bestehen. Wird 91 zuerst gespeichert, werden 25 und 41 übersprungen. Beschränken Sie das Polling in der Praxis pro Kanal auf einen Vorgang und wandeln Sie einen zwischendurch auftretenden Fehler 429 oder Berechtigungsfehler nicht in ein leeres Array um. Antworten verarbeiten den bestätigten Bereich nach erfolgreichem Polling vom Ältesten zum Neuesten. Gelöschte Beiträge lassen sich mit dieser Methode nicht wiederherstellen.

Verwandter Artikel: [Prüfung von Antworttexten](/insights/ai-reply-capability-guardrails/)
