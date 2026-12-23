---
title: Was, wenn die API beim 36. Eintrag ein 429 zurückgibt? So erstellen Sie einen Batch, der zwischendurch fortgesetzt werden kann
description: Am Beispiel einer Versandkostenabfrage für 47 Regionen, die beim 36. Eintrag stoppt, prüfen wir, wie nur bei unveränderten Eingabebedingungen ab der Unterbrechungsstelle fortgesetzt werden kann, und den Unterschied bei den Aufrufzahlen.
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - Batch-Verarbeitung
  - Python
processFigure:
  eyebrow: Ablaufdiagramm
  title: Fortsetzbare Versandkostenabfrage
  steps:
    - title: Abfrageliste
      description: Eingabebedingungen versionieren
      icon: i-lucide-inbox
    - title: Speicherort
      description: Erfolg und nächste Position speichern
      icon: i-lucide-settings
    - title: Fortsetzung
      description: Bei gleichen Bedingungen fortsetzen
      icon: i-lucide-check
---

Ich prüfe der Reihe nach die Versandkosten für 47 Präfekturen und stoße beim 36. Vorgang an das Anfragelimit. Wenn ich von vorn neu beginne, frage ich die 35 erfolgreichen Einträge bei knappstem Kontingent erneut ab.

Wer für einen Batch verantwortlich ist, der eine Read-API der Reihe nach aufruft, erstellt einen Ablauf, der nach einem 429 auch in einem separaten Prozess ab der Unterbrechungsstelle fortgesetzt werden kann.

Verifizierungsdatum: 2026-12-21

## Fehlgeschlagene Zeile nicht überspringen

Speichern Sie die als Nächstes zu versuchende Nummer. Wenn Sie die Nummer bereits beim Start der Abfrage erhöhen, geht der fehlgeschlagene Eintrag 36 verloren. Hier verwenden wir eine Funktion, die keinen echten API-Aufruf ausführt und nur einmal ein 429 zurückgibt.

Speichern Sie den folgenden Code mit Python 3.13 in `example.py` und führen Sie `python example.py` aus.

```python
def audit(resume, changed=False):
    saved = {}
    calls = 0
    failed = False
    version = "A"
    while len(saved) < 47:
        region = len(saved) + 1
        calls += 1
        status = 429 if region == 36 and not failed else 200
        if status == 429:
            failed = True
            current = "B" if changed else "A"
            if not resume or current != version:
                saved.clear()
            version = current
            continue
        saved[region] = (version, region * 10)
    assert set(saved) == set(range(1, 48))
    assert all(v == version for v, _ in saved.values())
    return calls

print(audit(False), audit(True), audit(True, changed=True))
assert audit(True) == 48
```

Ausführungsergebnis

```text
83 48 83
```

Von vorn: 36 + 47 = 83 Aufrufe; ab der Unterbrechungsstelle: 36 + 12 = 48 Aufrufe. Bei geänderten Bedingungen sind es wieder 83 Aufrufe. Auch im synthetischen Test für die Versandkostenabfrage waren es 83 und 48 Aufrufe. Da der 36. Eintrag enthalten ist, verbleiben noch 12 Einträge.

Zur Prüfung der Spezifikation verwenden wir die [MDN-Erklärung zur 429-Antwort](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429).

## Bei einer echten API nicht sofort erneut senden

Diese Schleife ist ein Experiment zum Vergleich der Aufrufzahlen. In der Implementierung prüfen Sie die vom Server vorgegebene Wartezeit, speichern den Zeitpunkt, ab dem fortgesetzt werden kann, und beenden den Vorgang. Legen Sie auch eine Obergrenze und die Anzahl der Wiederholungsversuche für den Fall fest, dass keine Wartezeit angegeben ist.

Bei dieser Prüfung wurde innerhalb derselben Prüfung innerhalb von 5 Minuten nur 1 Mal fortgesetzt und Produkte, Manuskript, Fertigungsbedingungen und Lagerbestand erneut geprüft. Wenn eine Ausführung mehrere Durchläufe umfasst, speichern Sie erfolgreiche Ergebnisse und Fortschritt in derselben Transaktion. Bei paralleler Verarbeitung führen Sie statt einer fortlaufenden Nummer eine Menge der erfolgreichen Regions-IDs. Vorgänge mit Seiteneffekten wie die Auftragsbestätigung lassen sich mit dieser reinen Abfragemethode allein nicht vor doppelter Ausführung schützen.

Siehe auch [HTTP-Wiederholungsversuche und die Bedeutung von Methoden](https://www.rfc-editor.org/rfc/rfc9110.html).

## Wartefrist speichern und Verbindung schließen

Wir gehen von einem regelmäßig gestarteten Job aus und übergeben die Zeit in Sekunden in UTC. Hier behandeln wir Retry-After nur im Sekundenformat. Bei einem HTTP-Datum wandeln Sie es in ein Datum um, berechnen die Differenz und stoppen die automatischen Wiederholungsversuche, wenn es nicht interpretierbar ist.

Die Spezifikation der verwendeten Funktionen finden Sie unter [Angabeformat für Retry-After](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After) und [HTTP-Kommunikation mit urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

Speichern Sie in einem leeren Arbeitsordner den folgenden Code in `lab.py` und führen Sie mit Python 3.13 `python lab.py` aus.

```python
import sqlite3
from contextlib import closing
from urllib.error import HTTPError

calls = []
def get(i):
    calls.append(i)
    if calls == [1,2]:
        raise HTTPError("https://example.org",429,"busy",{"Retry-After":"7"},None)
    return i*10

def tick(now, version):
    with closing(sqlite3.connect("job.db")) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS done(v TEXT,id INT,val INT,PRIMARY KEY(v,id));
        CREATE TABLE IF NOT EXISTS gate(k TEXT PRIMARY KEY, until_s INT);
        """)
        if db.execute("SELECT 1 FROM gate WHERE k='api' AND until_s>?",(now,)).fetchone():
            return "wait"
        for i in range(1,4):
            if db.execute("SELECT 1 FROM done WHERE v=? AND id=?",(version,i)).fetchone():
                continue
            try:
                value = get(i)
            except HTTPError as e:
                if e.code != 429: raise
                with db:
                    db.execute("REPLACE INTO gate VALUES('api',?)",(now+int(e.headers["Retry-After"]),))
                return "pause"
            with db:
                db.execute("INSERT INTO done VALUES(?,?,?)",(version,i,value))
        return "done"
print([tick(t,"v1") for t in (100,106,107)])
assert calls == [1,2,2,3]
print(calls)
```

Verifizierungsergebnis

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

Bei 106 Sekunden wird die API nicht aufgerufen, und bei 107 Sekunden wird Eintrag 2 erneut versucht.

## Lässt sich nach Beendigung des Prozesses fortsetzen?

Kopieren Sie `lab.py` in einen neuen leeren Ordner und ersetzen Sie die ab `print([tick` am Ende stehenden 3 Zeilen durch die folgenden 2 Zeilen.

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

Führen Sie im selben Ordner nacheinander `python lab.py 100`, `python lab.py 106` und `python lab.py 107` aus. Bei jedem Durchlauf beendet sich Python, und nur `job.db` bleibt für den nächsten Prozess erhalten.

```text
pause [1, 2]
wait []
done [2, 3]
```

Eine leere Liste zeigt, dass während der Wartezeit keine Abfrage erfolgt ist. Wenn in der letzten Zeile eine 1 steht, wurden die erfolgreichen Ergebnisse nicht zurückgelesen. Prüfen Sie den Ausführungsort und die Version der Eingabebedingungen.

In einer echten Verbindung ersetzen Sie get durch urllib.request.urlopen mit Timeout, prüfen die erfolgreiche Antwort und speichern sie erst dann. Die Frist berechnen Sie ab dem Zeitpunkt, zu dem tatsächlich ein 429 empfangen wurde. Auch wenn Sie die Version der Eingabebedingungen ändern, wird dieselbe Wartefrist für dieselbe API gemeinsam genutzt. Wenn es mehrere Ausführungsquellen gibt, serialisieren Sie die Starts.

Verwandter Artikel: [Bildauslieferung und API-Limits](/insights/public-image-cache-and-api-rate-limits/)
