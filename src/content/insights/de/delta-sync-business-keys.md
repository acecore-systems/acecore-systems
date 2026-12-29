---
title: Was wird bei der CSV-Differenzsynchronisierung verglichen? Trennung von Abrufzeitpunkt und Geschäftsdaten
description: Wie Sie aus einer täglich aktualisierten CSV-Datei nur neue Zeilen und Korrekturen senden. Anhand von Beispielen zu geänderten Abrufzeitpunkten, fehlenden Zeilen und der erneuten Ausführung mit denselben Daten.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - Datensynchronisierung
processFigure:
  eyebrow: Strukturdiagramm
  title: Zusammenhang zwischen Original und Versandregister
  steps:
    - title: Abrufquelle
      description: Original und Abrufzeitpunkt speichern
      icon: i-lucide-inbox
    - title: Differenzerkennung
      description: Geschäftsdaten anhand einer festen ID vergleichen
      icon: i-lucide-settings
    - title: Zielsystem
      description: Versandregister nach Bestätigung der Übernahme aktualisieren
      icon: i-lucide-check
---

Die Datei wird jeden Tag aktualisiert, aber tatsächlich geändert hat sich nur der Abrufzeitpunkt. Wird die Versandentscheidung anhand des Hash-Werts der Originaldatei getroffen, werden jeden Morgen alle Zeilen als aktualisierungsbedürftig markiert.

Wir bauen ein System, mit dem Personen, die eine CSV-Datei in ein externes System synchronisieren, keine Aktualisierung verpassen und dieselbe Änderung erneut senden können.

Überprüft am 2026-12-21

## Dieselbe Zeile und derselbe Wert

Die unveränderliche Einrichtungs-ID in den Quelldaten dient als Abgleichschlüssel. Der Name wird korrigiert und ist daher ein Vergleichsmerkmal. Spaltenreihenfolge und Abrufzeitpunkt der Tabelle werden von der Versandentscheidung ausgenommen, bleiben für Untersuchungen aber im Original erhalten.

Mit Python 3.13 speichern Sie den folgenden Code in `example.py` und führen `python example.py` aus.

```python
import csv, io
def parse(text):
    rows = {}
    for r in csv.DictReader(io.StringIO(text)):
        key = r["id"].strip()
        if not key or key in rows:
            raise ValueError("missing or repeated id")
        rows[key] = (r["name"].strip(), r["area"].strip())
    return rows
old = parse("id,name,area,at\n01,A,東,月\n02,B,西,月\n04,D,北,月")
new = parse("id,name,area,at\n01,A,東,火\n02,B,南,火\n03,C,西,火")
def diff():
    return [k for k in new if old.get(k) != new[k]]
print("send", diff(), "review", sorted(old.keys()-new.keys()))
assert diff() == ["02","03"]
for k in diff():  # 模擬の受領確認
    old[k] = new[k]
assert diff() == []
print("repeat", diff())
```

Ausführungsergebnis

```text
send ['02', '03'] review ['04']
repeat []
```

01 hat sich nur in der Uhrzeit geändert, 02 ist eine Korrektur und 03 ist neu. 04, das nicht mehr gefunden wurde, bleibt zur Überprüfung vorgemerkt. Selbst an Tagen, an denen der Abruf mitten in der Paginierung abbricht, müssen die übrigen Einrichtungen nicht gelöscht werden.

Zur Prüfung der Spezifikation verwenden wir [SQLite UPSERT](https://www.sqlite.org/lang_upsert.html).

## Wenn keine Empfangsbestätigung zurückkommt

Wird der Vorgang zwischen Versand und Aktualisierung des Versandregisters gestoppt, erscheint beim nächsten Mal dieselbe Differenz erneut. Auf der Empfängerseite werden Quell-ID und Änderungsversion gemeinsam aufgezeichnet, sodass ein erneuter Versand derselben Version die Historie nicht anwachsen lässt. An Tagen, an denen sich die Regeln zur Namensnormalisierung ändern, vergleichen wir zunächst die Anzahl, ohne zu versenden.

Auch mit dem eigentlichen Erfassungstool haben wir Änderungen getestet, die Veränderungen allein durch Abrufzeitpunkt oder Hash-Wert des Originals ausschließen und gleichzeitiges Schreiben durch eine Ad-hoc-Ausführung und die regelmäßige Verarbeitung verhindern. Dieses Beispiel prüft die Differenzerkennung. Der unbeaufsichtigte Dauerbetrieb und der erfolgreiche Abruf von externen Websites werden separat gemessen.

Siehe auch [SQLite-Transaktionen](https://www.sqlite.org/lang_transaction.html).

## Differenzen und ausstehende Übertragungen gemeinsam speichern

Dies ist ein Beispiel für die geordnete Übergabe vom einzelnen Importprozess an den Empfänger. Weil auch Änderungen, die den ursprünglichen Zustand wiederherstellen, in der Historie verbleiben müssen, ist eine Duplikatprüfung allein anhand des Inhalts-Hash-Werts problematisch. Wir betrachten A→B→A als drei getrennte Versionen.

Die Spezifikation der verwendeten Funktionen können Sie in [CSV-Dateien in Python lesen](https://docs.python.org/ja/3/library/csv.html) prüfen.

Speichern Sie den folgenden Code in einem leeren Arbeitsordner als `lab.py`. Mit Python 3.13 führen Sie dann `python lab.py` aus.

```python
import csv, sqlite3, io
db = sqlite3.connect(":memory:")
remote = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE current(id TEXT PRIMARY KEY,name TEXT,rev INT);
CREATE TABLE pending(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev));
""")
remote.execute("CREATE TABLE history(id TEXT,rev INT,name TEXT,PRIMARY KEY(id,rev))")
def ingest(source):
    with db:
        for row in csv.DictReader(io.StringIO(source)):
            key,name = row["id"],row["name"].strip()
            old = db.execute("SELECT name,rev FROM current WHERE id=?",(key,)).fetchone()
            if old and old[0] == name: continue
            rev = old[1]+1 if old else 1
            db.execute("REPLACE INTO current VALUES(?,?,?)",(key,name,rev))
            db.execute("INSERT INTO pending VALUES(?,?,?)",(key,rev,name))
def send(drop_ack):
    for record in db.execute("SELECT * FROM pending ORDER BY id,rev").fetchall():
        with remote:
            remote.execute("INSERT INTO history VALUES(?,?,?) ON CONFLICT(id,rev) DO NOTHING",record)
        if drop_ack: return
        with db:
            db.execute("DELETE FROM pending WHERE id=? AND rev=?",record[:2])
ingest("id,name,time\n01,A,1\n01,A,2\n01,B,3\n01,A,4")
send(True)
send(False)
rows = remote.execute("SELECT rev,name FROM history ORDER BY rev").fetchall()
assert rows == [(1,"A"),(2,"B"),(3,"A")]
print(rows)
```

Prüfergebnis

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

Wir haben einen Zustand erzeugt, in dem die Verbindung unmittelbar nach der Annahme des Eintrags 1 abbrach. Auch nach erneutem Versand umfasst die Historie 3 Zeilen. Wenn der Empfänger auch den aktuellen Wert aktualisiert, wird in derselben Transaktion wie beim Anlegen des Historieneintrags nur dann überschrieben, wenn die empfangene Version größer ist als die aktuelle Version. Die Quell-ID wird als Text gelesen, wobei die führende 0 erhalten bleibt. Fehlende Zeilen werden nur dann als Löschungen interpretiert, wenn eine vollständige Erfassung aller Datensätze überprüft werden kann.

Verwandter Artikel: [Erneute Erfassung öffentlicher Daten](/insights/public-register-snapshot-review/)
