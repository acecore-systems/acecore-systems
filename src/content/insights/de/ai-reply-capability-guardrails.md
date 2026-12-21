---
title: "KI-Antworten dürfen keine unerfüllbaren Versprechen machen"
description: "Unbegründete KI-Versprechen verhindern: Gespräch, gemessene Teilnahme, Aktualität und Abruffehler, persona-konforme Meldungen, ähnliche Texte und Prüfungen vor dem Senden."
date: "2026-10-06T01:10:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/ai-reply-capability-guardrails-cover-v1.webp
tags: ["AI", "Security", "Web"]
callout:
  type: note
  title: "Verallgemeinerter Fall; kein konkretes Gespräch wird veröffentlicht"
  text: "Der Fall behandelt Änderungen an Richtlinien und Klassifizierung, Prüfungen vor dem Versand, Tests, Bereitstellung und eine begrenzte betriebliche Beobachtung. Beiträge oder Konten anderer Personen werden nicht einbezogen; außerdem wird nicht belegt, dass sich jede Formulierung eines falschen Versprechens verhindern lässt."
processFigure:
  title: "Aktionsbelege"
  steps:
    - title: "Eingabe"
      description: "action + receipt"
      icon: i-lucide-inbox
    - title: "Prüfung"
      description: "Aktionsbelege"
      icon: i-lucide-settings
    - title: "Ergebnis"
      description: "notify review"
      icon: i-lucide-check
articleKind: implementation
---

> Aktualisierung November 2026: Die ausdrückliche Anfrage des Urhebers und die Freigabe des vorgeschlagenen Textes sind getrennte Schritte. Vor dem Senden Status und Duplikate prüfen; bei unklarem Ergebnis abgleichen statt automatisch erneut senden. Freigabe belegt keine Veröffentlichung.

Definieren Sie öffentliche Auskünfte, Übergaben an Mitarbeitende und tatsächliche Buchungen als getrennte Fähigkeiten. [OWASP: Excessive Agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) unterstützt die Gestaltung erlaubter Aktionen und Freigaben. Der folgende Text behandelt Antwortgrenzen, ohne plattformspezifische Verfahren zum automatisierten Versand.

Auch eine natürlich klingende Informationsantwort darf nicht ohne Beleg versprechen, dass sich eine mitarbeitende Person später meldet oder zu einer bestimmten Zeit teilnimmt. Dieser verallgemeinerte Bericht über einen internen Antwortablauf nennt weder Plattform noch Gespräch.

## Festlegen, was der Assistent erklären und was er ausführen kann

Öffentliche Informationen zu erläutern, die Wünsche einer Person zu klären und tatsächlich Kontakt aufzunehmen oder teilzunehmen sind unterschiedliche Fähigkeiten. Lege die Rolle des Assistenten in den Anweisungen fest und wende sie auf erste Antworten, Folgeantworten und Prüfungen vor dem Versand gleichermaßen an. Eine Einstellung für mehr Schlussfolgerungsaufwand verleiht keine Handlungsbefugnis und gibt keinen Mitarbeitendenkalender frei.

## Den Gesprächsstatus statt einzelner Schlüsselwörter verwenden

Übermittle den ursprünglichen Beitrag, den tatsächlich bestätigten jüngsten Austausch, bereits erteilte Hinweise, offene Fragen und den Abschlussstatus des Gesprächs. Ordne jemanden nicht allein wegen eines passenden Wortes als teilnahmeinteressiert ein, wenn die Person einen anderen Wunsch geäußert hat. Ein falsches Versprechen aus einer früheren KI-Antwort ist ebenfalls kein Beleg dafür, dass jemand handeln wird.

## Sprecher und Bedeutung vor dem Versand prüfen

„Eine mitarbeitende Person meldet sich später“ ist ein Versprechen der Person, die handeln soll. Ein Zitat der anderen Person und ein allgemeiner Hinweis auf eine Veranstaltung haben eine andere Bedeutung. Sperre nicht pauschal eine Zeichenfolge, sondern prüfe Rolle, Gesprächsstatus und Belege für die Handlung. Halte mehrdeutige Antworten zurück und gib sie bei Bedarf an einen Menschen weiter. Außerdem muss verhindert werden, dass die Generierung so fortgesetzt wird, als seien Quellen geprüft worden, wenn der Abruf fehlschlägt oder eine ungültige Antwort liefert. Diese Stop-Bedingung auf der Abrufseite wurde nur im korrigierten Code und in der PR-Prüfung bestätigt; der Betrieb dieses Pfads in Produktion wurde nicht bestätigt.

## Ähnliche Formulierungen und verschiedene Anfragen nicht verwechseln

Unterscheide einen Beitrag, der Teilnehmende sucht, von der Aussage einer Person, dass sie teilnehmen möchte. Ähnliche Formulierungen machen Produkte, Editionen oder Nutzungsbedingungen nicht gleich; vermische keine Hinweise für unterschiedliche Umgebungen. Prüfe vor dem Versand auch unbegründete Dankesäußerungen und Antworten, die eine Person bereits als angenommen behandeln. Selbst wenn Antworten priorisiert werden, braucht es bei Rate Limits begrenzte Wartezeiten und Schutz vor Duplikaten. Eine Wartezeit oder ausgelassene Antwort darf nicht als erfolgreicher Versand protokolliert werden.

## Die Antwort aus der Anleitung kopieren

Auf Discord baten wir um „`承認`“ als Zustimmung zur Veröffentlichung. Wer die Anführungszeichen mitkopierte, wurde teils erneut gefragt. Jetzt akzeptieren wir auch diese Antwort und melden das Ergebnis zurück.

Testen Sie `承認`, `「承認」` und `承認しません` (ich stimme nicht zu). Eine Teilstringsuche würde die Ablehnung übersehen. Prüfen Sie bei geändertem Text auch bei korrektem Absender und Bezug, welche Fassung vorlag.

## Alte Entwürfe erneut anhand der aktuellen Bedingungen prüfen

Ein beim Erstellen geprüfter Entwurf kann veraltet sein, wenn sich Gespräch oder Richtlinie ändern. Prüfe ihn unmittelbar vor dem Versand erneut anhand des neuesten Status und sende keine Entwürfe für geschlossene Gespräche. Protokolliere einen ausgelassenen Versand und ein geschlossenes Gespräch getrennt von einem erfolgreichen Versand. Eine Antwort kann auch entfallen, wenn eine unnötige Frage den Austausch nur verlängern würde.

## Gemessene Teilnehmer und Beobachtungszeit verwenden

Meldungen trennen Menschen im öffentlichen Sprachchat und gleichzeitige Spieler aller überwachten Minecraft-Server. Einer der Werte muss 15 erreichen; beide werden nicht addiert. Alle Minecraft-Quellen müssen innerhalb von 30 Sekunden liegen, Sprachchat innerhalb von 120 Sekunden. Ist nur ein qualifizierender Wert verfügbar, nur diesen beschreiben.

Fehlende oder veraltete Daten sind nicht null. Erst wenn beide verfügbar und unter der Grenze sind, wird ein neuer Anstieg vorbereitet. Während desselben Anstiegs nicht erneut posten und mindestens 3 Stunden nach dem vorherigen Sendeversuch warten. Reines Teilnehmer-Polling ruft keine KI auf.

## Persona erhalten und fast gleiche Meldungen auslassen

Jede Meldung nutzt gemeinsame Persona, Ton und die letzten 20 Meldungen, mit eigener Teilnehmerzeile. Zahlen und Beobachtungszeiten stammen nicht vom Modell, sondern aus neuen Messungen nach der Erzeugung. Ändern sich nur Zahlen, einmal neu erzeugen und bei weiterer Ähnlichkeit auslassen. Fehler, erforderliche menschliche Prüfung oder geänderte qualifizierende Metrik blockieren das Posting ohne feste Ersatzvorlage.

Gültiger Text allein genügt nicht. Konto, Sitzung, Sperren, gegenseitigen Ausschluss und Aktualität vor dem Klick erneut prüfen. Unklare Ergebnisse nicht automatisch erneut senden; Erfolg erst nach öffentlichem Abgleich von Autor, Volltext und Zeit. Implementierung, Tests, Einstellungen und begrenzter Betrieb wurden geprüft; ein echter erfolgreicher Post nach Erreichen der Grenze ist hier nicht belegt. Geprüft am 14. Oktober 2026.

<figure class="article-diagram" data-layout="branches" data-tone="violet" data-count="3" aria-labelledby="diagram-ai-reply-capability-guardrails">
  <figcaption>
    <strong id="diagram-ai-reply-capability-guardrails">Belege, Aktualität und Senderechte prüfen</strong>
    <span>Natürliche Sprache erlaubt kein Posting. Fehlende Daten sind nicht null; vor dem Senden erneut prüfen.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8M8 16h6"/></svg></span>
      <strong>Kontext und Messwerte lesen</strong>
      <span>Sprecher, Anfrage, Teilnehmer und Zeit prüfen.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10l2 2 3-4"/></svg></span>
      <strong>Belegt erzeugen und prüfen</strong>
      <span>Fähigkeit, Persona, Ähnlichkeit und Bedingungen abgleichen.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">3</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
      <strong>Erlaubt senden oder warten</strong>
      <span>Sitzung, Aktualität und Ausschluss prüfen; Unklares nicht erneut senden.</span>
    </li>
  </ol>
</figure>

## Was geprüft wurde und was noch nicht belegt ist

Klassifizierung und Prüfungen vor dem Versand wurden überarbeitet, Regressionstests ausgeführt, generierte Entwürfe geprüft und nach der Bereitstellung begrenzte Betriebsbeobachtungen vorgenommen. Das belegt keine Sicherheit für jedes Gespräch, jede Umformulierung oder jede Modelländerung. Externer Versand erfordert neben Inhaltsprüfungen auch betriebliche Berechtigung und Freigabe. Die oben beschriebene Abruf-Stop-Bedingung wurde im Code und in einem PR geprüft; ihr Betrieb in Produktion bleibt ungeprüft.

Zu Grenzen der Sucheingabe siehe [Öffentliches HTML sicher mit Vectorize synchronisieren](/de/insights/cloudflare-vectorize-safe-implementation/); zur Darstellung siehe [Markdown-Links in KI-Chatantworten sicher darstellen](/de/insights/ai-chat-markdown-link-safety/).

## Aktionsbelege — Lokaler Test

In einem leeren Ordner als `check.mjs` speichern und `node check.mjs` ausführen. Node.js 24.24.0 genügt.

```js
const allowed = new Set(["notify"]);
for (const [action, receipt] of [
  ["notify", "N1"],
  ["notify", ""],
  ["refund", "R1"],
]) {
  console.log(action, allowed.has(action) && receipt ? "review" : "hold");
}
```

**Geprüfte Ausgabe (2026-12-21)**

```text
notify review
notify hold
refund hold
```

Belege vom ausführenden Dienst beziehen. Ohne Berechtigung bleibt die Aktion gesperrt. review erfordert eine menschliche Prüfung vor dem Versand.
