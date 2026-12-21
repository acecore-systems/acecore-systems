---
title: "Discord-Besprechungen verarbeiten: Aufzeichnung, Transkription und Abschluss"
description: "So planen Sie den Ablauf vom Audioempfang bis zur Transkription sowie Einwilligung, Aufbewahrung und Abschlussprüfung."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Discord", "Audio", "Betrieb"]
processFigure:
  title: "Sitzungsbeschlüsse"
  steps:
    - title: "Eingabe"
      description: "lines"
      icon: i-lucide-inbox
    - title: "Prüfung"
      description: "Sitzungsbeschlüsse"
      icon: i-lucide-settings
    - title: "Ergebnis"
      description: "review / ok"
      icon: i-lucide-check
articleKind: implementation
---

Wer aus Besprechungen Protokolle erstellt, muss neben dem Audioempfang auch die Information der Teilnehmenden, die Übermittlung und den Abschluss laufender Aufträge planen. Die folgenden Beispiele stammen aus Funktionstests mit künstlichen Audiodaten.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-discord-audio-processing-boundaries">
  <figcaption><strong id="diagram-discord-audio-processing-boundaries">Vom Empfang bis zum Abschluss</strong><span>Die Schritte für Einwilligung, Verarbeitung und Abschlussprüfung.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>Vor der Teilnahme</strong><span>Über Aufzeichnung, Übermittlung und Aufbewahrung informieren.</span></li>
    <li><strong>Empfangen und aufteilen</strong><span>Audio in Abschnitte teilen und laufende Aufträge verfolgen.</span></li>
    <li><strong>Beenden</strong><span>Die Annahme schließen und laufende Abschnitte abwarten.</span></li>
  </ol>
</figure>

## Aufzeichnung und Transkription planen

Informieren Sie die Teilnehmenden vor Beginn über Aufzeichnung, Empfänger, Aufbewahrungsdauer und Zweck. Legen Sie fest, wie Sie mit Personen umgehen, die der Teilnahme oder der Aufzeichnung widersprechen. Die Hinweise müssen auch beim späteren Beitritt oder bei der Wiederaufnahme sichtbar sein. Audio und Transkripte können personenbezogene Daten enthalten. Definieren Sie deshalb im Voraus die Zugriffsrechte, das Löschverfahren und die Inhalte von Protokolldateien.

Verbindungsaufbau, Audioempfang, Aufteilung, Transkription und Erstellung des Besprechungsprotokolls sind eigene Verarbeitungsschritte. Prüfen Sie die Voraussetzungen in der [Discord-Dokumentation für Sprachverbindungen](https://docs.discord.com/developers/topics/voice-connections) und gleichen Sie sie mit den Bedingungen der verwendeten Bibliothek und des Anbieters ab.

## Fertige Aufträge freigeben und laufende Aufträge abwarten

Unser Discord-Bot in Rust teilt das Audio etwa alle 15 Sekunden oder bei Stille auf und begrenzt die Zahl der gleichzeitigen Transkriptionen. Die Anzeige ausstehender Arbeit enthielt zuvor auch bereits beendete Aufträge. Deshalb verfolgt der Bot nun nur laufende Aufträge. Beim Beenden verarbeitet er das bereits empfangene Audio, schließt die Annahme und wartet die laufenden Abschnitte ab.

Im Regressionstest kehrte die Anzahl der verfolgten Aufträge nach 16 aufeinanderfolgenden Abschnitten auf null zurück. Beim Beenden speicherte der Bot zudem den letzten laufenden Abschnitt, bevor er den Vorgang abschloss. Der Test prüfte die Ablaufsteuerung. Speicherverbrauch bei langen Besprechungen und die Audioqualität aller Teilnehmenden stehen noch zur Prüfung aus.

## Die letzten Zeilen von Transkript und Protokoll vergleichen

Bei einer im Dezember 2026 geprüften Sitzung von rund 81 Minuten reichte die Aufzeichnung bis 8 Sekunden vor Schluss. Die Beschlusserkennung stoppte bei Eintrag 774 von 1.490. Verbindungsdauer und letzte Speicherung allein hätten die Lücke verdeckt.

Die Eingabe überschritt das Längenlimit. Wir kürzten Wiederholungen und verknüpften Beschlüsse mit den Aussagen. Beim Rollout stand der Test bis zum letzten Beschluss einer weiteren langen Sitzung noch aus.

Testen Sie ein Gespräch, in dem aus dem anfangs vorgeschlagenen Mittwoch zum Schluss Freitag wird. Das Protokoll soll Freitag nennen und die spätere Aussage belegen.

## Mit künstlichem Audio testen

Nutzen Sie kurze künstliche Aufnahmen, um Stille, fortlaufende Sprache, ausgeschöpfte Kapazität und einen Abschnitt unmittelbar vor dem Beenden zu testen. Prüfen Sie für Empfang, Konvertierung, Übermittlung und Speicherung jeweils, ob der Schritt abgeschlossen wurde. Legen Sie fest, wie Sie Fehler erneut verarbeiten und Daten löschen. Klären Sie vor dem Einsatz in einer echten Besprechung die Information und Einwilligung der Teilnehmenden, die Zugriffsrechte und die Aufbewahrungsfristen. Stand: 2026-11-17.

## Sitzungsbeschlüsse — Lokaler Test

In einem leeren Ordner als `check.mjs` speichern und `node check.mjs` ausführen. Node.js 24.24.0 genügt.

```js
const lines = [
  [1, "水曜"],
  [8, "保留"],
  [12, "金曜"],
];
const [id, day] = lines.at(-1);
for (const [ref, value] of [
  [1, "水曜"],
  [1, "金曜"],
  [12, "金曜"],
]) {
  console.log(ref, value, ref === id && value === day ? "ok" : "review");
}
```

**Geprüfte Ausgabe (2026-12-21)**

```text
1 水曜 review
1 金曜 review
12 金曜 ok
```

Auch beim richtigen Wochentag reicht der erste Vorschlag als Beleg nicht aus. Den endgültigen Beschluss manuell markieren.
