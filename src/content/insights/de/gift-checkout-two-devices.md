---
title: "Einen Online-Shop bauen, mit dem man an Personen schenken kann, deren Adresse man nicht kennt: So wird die Eingabe des Empfängers auf der Ansicht des Bestellenden wiedergegeben"
description: Ein Design, bei dem dem Schenkenden nur der Betrag einschließlich Versandkosten zurückgegeben wird, wenn der Empfänger die Adresse auf einem anderen Gerät eingibt. Geprüft wird das Verhalten bei einem veralteten Tab und beim erneuten Senden der Adresse.
date: "2026-12-25T11:30:00+09:00"
author: gui
image: /images/insights/covers/cloudflare-payment-event-boundaries-cover-v1.webp
tags:
  - EC
  - Web API
  - JavaScript
processFigure:
  eyebrow: Strukturdiagramm
  title: Ansichten beider Personen und Bestellstatus
  steps:
    - title: Ansicht des Empfängers
      description: Lieferadresse festlegen
      icon: i-lucide-inbox
    - title: Bestelldienst
      description: Versandkosten und Bestellversion aktualisieren
      icon: i-lucide-settings
    - title: Ansicht des Schenkenden
      description: Nur den Zahlungsbetrag erneut abrufen
      icon: i-lucide-check
---

Der Schenkende lässt den Warenkorb geöffnet, während der Empfänger die Adresse über ein anderes Smartphone eingibt. Wann wird der Zahlungs-Button aktiviert? Damit keine Zahlung mit veralteten Versandkosten erfolgt, sind sowohl eine Aktualisierung der Ansicht als auch eine Prüfung der Version unmittelbar vor der Zahlung erforderlich.

Wer eine Geschenkbestellung implementiert, erstellt eine API, die nach einer Aktualisierung durch den Empfänger keine Zahlung mit veralteten Versandkosten akzeptiert.

Geprüft am: 2026-12-21

## Aus einer Bestellung zwei Antworten erstellen

Die folgende Funktion ist ein Beispiel für den Einsatz auf dem Server, nachdem Identitätsprüfung und Prüfung des Zugriffs auf die Bestellung abgeschlossen sind. An den Schenkenden werden nur freigegebene Felder zurückgegeben. Wenn die Adresse an den Browser gesendet und erst dort per CSS ausgeblendet wird, bleibt sie in den übertragenen Daten enthalten.

Dies ist ein Ausführungsbeispiel mit Node.js 24. Speichern Sie den folgenden Code als `example.mjs` und führen Sie `node example.mjs` aus.

```javascript
import assert from "node:assert/strict";
const order = { rev: 1, price: 3000, shipping: null, address: null };
const notices = new Set();
function sender() {
  const { rev, price, shipping } = order;
  return { rev, total: shipping === null ? null : price + shipping };
}
function receive(address) {
  if (order.address !== null) return;
  Object.assign(order, { address, shipping: 600, rev: order.rev + 1 });
  notices.add("gift-42:ready");
}
const old = sender();
receive("架空の配送先");
receive("別の入力");
const latest = sender();
assert.equal(old.total, null);
assert.notEqual(old.rev, order.rev);
assert.deepEqual(latest, { rev: 2, total: 3600 });
assert.equal(notices.size, 1);
console.log(JSON.stringify(latest), notices.size);
```

Ausführungsergebnis

```text
{"rev":2,"total":3600} 1
```

Selbst wenn die Eingabe 2-mal erfolgt, gibt es nur 1 Benachrichtigungskandidaten. An den Schenkenden werden nur Version und Gesamtbetrag zurückgegeben. Auch bei der bestehenden Geschenkfunktion wurde mit einer simulierten Bestellung geprüft, dass nach der Registrierung 1 E-Mail gesendet wird und Versandkosten sowie Gesamtbetrag in einem anderen Tab angezeigt werden.

Zur Überprüfung der Spezifikation verwenden wir [die Page Visibility API von MDN](https://developer.mozilla.org/ja/docs/Web/API/Page_Visibility_API).

## Beim Rückkehren zum Tab erneut abrufen

Wird im Browser über visibilitychange der sichtbare Zustand erkannt und dann erneut abgerufen, erreicht die Aktualisierung auch Personen, die nach dem Lesen einer E-Mail zurückkehren. Für Personen, die den Tab geöffnet lassen, bleibt auch eine manuelle Aktualisierung erhalten. Treffen Antworten in umgekehrter Reihenfolge ein, wird keine ältere Version als die aktuelle dargestellt.

Bei der Zahlung berechnet der Server Version und Betrag neu und fordert bei einer Abweichung eine erneute Bestätigung an. Das Set im Arbeitsspeicher aus dem obigen Beispiel wird zwischen Prozessen nicht gemeinsam genutzt. In der Produktion werden Bestell-ID und Benachrichtigungsart mit einer Eindeutigkeitsbedingung versehen, und die erstmalige Festlegung der Adresse sowie die Reservierung der Benachrichtigung werden in derselben Transaktion gespeichert.

Das Folgende ist ein Auszug zur Einbindung. Er ist im obigen Ausführungsergebnis nicht enthalten.

```javascript
// ブラウザ側。render は画面表示用の関数
let shown = 0;
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  const res = await fetch("/api/gift/current", { cache: "no-store" });
  if (!res.ok) return;
  const view = await res.json();
  if (view.rev > shown) {
    shown = view.rev;
    render(view);
  }
});
```

Siehe auch [fetch bei MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/fetch).

## Wenn der Kauf-Button bei veralteter Ansicht gedrückt wird

Ausgeführt wird dies auf einem Server, auf dem die Authentifizierung des Bestellenden und die Prüfung des Zugriffs auf die betreffende Bestellung abgeschlossen sind. Die Adresse wird an einem separaten Speicherort abgelegt; hierher werden nur Gebührenklasse und Version übergeben. Im Beispiel wird der Produktpreis auf 1000 Yen festgelegt.

Mit [Prüfung der Antwort bei Fetch](https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch) können Sie die Spezifikation der verwendeten Funktion prüfen.

Speichern Sie den folgenden Code in einem leeren Arbeitsordner als `lab.py` und führen Sie anschließend mit Python 3.13 `python lab.py` aus.

```python
import sqlite3
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders(id INT PRIMARY KEY,rev INT,zone TEXT,state TEXT);
CREATE TABLE outbox(id INT,kind TEXT,amount INT,PRIMARY KEY(id,kind));
INSERT INTO orders VALUES(1,1,'near','open');
""")
def checkout(order,rev,amount):
    db.execute("BEGIN IMMEDIATE")
    with db:
        row=db.execute("SELECT rev,zone FROM orders WHERE id=? AND state='open'",(order,)).fetchone()
        if not row: return 409
        price=1000+{"near":300,"far":800}[row[1]]
        if (rev,amount)!=(row[0],price): return 409
        db.execute("UPDATE orders SET state='pending' WHERE id=?",(order,))
        db.execute("INSERT INTO outbox VALUES(?,'pay',?)",(order,price))
        return 202
with db:
    db.execute("UPDATE orders SET zone='far',rev=rev+1 WHERE id=1 AND state='open'")
codes=[checkout(1,*p) for p in [(1,1300),(2,1300),(2,1800),(2,1800)]]
assert codes==[409,409,202,409]
print(codes,db.execute("SELECT * FROM outbox").fetchall())
```

Prüfergebnis

```text
[409, 409, 202, 409] [(1, 'pay', 1800)]
```

Eine Ansicht, die 409 erhält, ruft die Bestellung erneut ab, zeigt die Differenz an und fordert den Käufer zur Bestätigung auf. 202 bedeutet, dass nur die Speicherung der Zahlungsanforderung abgeschlossen ist. In einem separaten Vorgang wird mit Bestell-ID und Zahlungsversuchsnummer als Schlüssel eine Anfrage an den Zahlungsanbieter gesendet und nach Prüfung des Ergebnisses abgeschlossen. Würde eine ausstehende Adressänderung zugelassen, würde sich der Betrag erneut verschieben. Daher wird auch auf Empfängerseite open als Bedingung für die Aktualisierung aufgenommen.

Verwandter Artikel: [Zahlungs- und Erstattungs-Webhooks sicher verarbeiten: Statusabgleich in Workers](/insights/cloudflare-payment-event-boundaries/)
