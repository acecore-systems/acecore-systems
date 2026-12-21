---
title: "Sveltia CMS in Astro einführen: Bearbeitung, Bilder und Authentifizierung"
description: "Beginnen Sie Sveltia CMS in Astro mit häufig bearbeiteten Artikeln und prüfen Sie Bildspeicher, öffentliche URLs und Neuladen bei Konflikten."
date: 2026-06-07T16:00
lastUpdated: "2026-12-21T17:54:00+09:00"
author: gui
tags: ["Technologie", "CMS", "Astro", "Cloudflare", "Sicherheit"]
image: "/images/insights/covers/cms-selection-and-turnstile-cover-v2.webp"
processFigure:
  title: Ablauf der Sveltia-CMS-Einrichtung
  description: Admin-App, Authentifizierung, editierbare Inhalte, Medien und PR-Prozess sollten getrennt entworfen werden.
  steps:
    - title: Admin-App hinzufügen
      description: index.html und config.yml unter public/admin ablegen und Sveltia CMS laden.
      icon: i-lucide-layout
      accent: brand
    - title: GitHub konfigurieren
      description: Repo, Branch, OAuth Worker und CMS-Commit-Messages vor der Nutzung festlegen.
      icon: i-lucide-git-branch
      accent: emerald
    - title: Editierbaren Bereich begrenzen
      description: Nur Blog, Autoren, Tags und japanische Source-JSONs als Collections freigeben.
      icon: i-lucide-file-text
      accent: amber
    - title: Betrieb automatisieren
      description: main als Veröffentlichungsbranch nutzen und validierte Direct Commits, Pages-Deployments und Übersetzungs-Tasks verbinden.
      icon: i-lucide-git-pull-request
      accent: slate
compareTable:
  title: Vor und nach dem CMS
  before:
    label: Markdown manuell bearbeiten
    items:
      - Aktualisierungen sind vor allem für GitHub- oder Editor-Nutzer einfach
      - Bildpfade, Autoren-IDs und Tags werden leicht falsch getippt
      - Japanische Source und Übersetzungen können vermischt werden
      - Speicherziel und beschreibbare Pfade können unklar sein
  after:
    label: Bearbeitung mit Sveltia CMS
    items:
      - Markdown und JSON lassen sich im Browserformular bearbeiten
      - relation, image und select reduzieren ungültige Werte
      - Nur CMS-Commits lösen Übersetzungs-Tasks aus
      - Ein Same-Origin-Proxy validiert erlaubte Inhalte und schreibt einen Direct Commit nach main
callout:
  type: note
  title: Annahme dieses Leitfadens
  text: Sveltia CMS ist eine Browser-Admin-App, die Markdown und JSON über ein Git-Backend bearbeitet. Das Beispiel stammt von Acecore, ist aber auf viele Astro-Websites übertragbar.
checklist:
  title: Einrichtungs-Checklist
  items:
    - text: Sveltia CMS aus public/admin/index.html laden
      checked: true
    - text: GitHub Backend und Collections in public/admin/config.yml definieren
      checked: true
    - text: OAuth Worker für mehrere Editoren verwenden
      checked: true
    - text: media_folder und public_folder mit Astros public-Verzeichnis abgleichen
      checked: true
    - text: Festlegen, wie CMS-Commits Übersetzung oder Veröffentlichung auslösen
      checked: true
faq:
  title: Häufige Fragen
  items:
    - question: Für welche Websites eignet sich Sveltia CMS?
      answer: Für statische Websites, deren Markdown oder JSON im Repository liegt, etwa Astro, Hugo oder VitePress. Man ergänzt ein CMS ohne externe Datenbank.
    - question: Reicht ein GitHub Personal Access Token?
      answer: Für lokale Tests ja; ein PAT sollte jedoch nicht für die Bearbeitung in Produktion geteilt werden. Bei Acecore werden heute die Anmeldung über AcecoreID / Cloudflare Access und die verknüpfte GitHub-Identität geprüft. Vor dem Speichern wird die Schreibberechtigung für das Repository geprüft; eine eigene GitHub App übernimmt die Dateioperationen. Die OAuth-Worker-Anleitung unten beschreibt den früheren Stand.
    - question: Sollten alle Sprachen im CMS editierbar sein?
      answer: Für kleine Teams ist es sicherer, nur die japanische Source im CMS zu bearbeiten und Übersetzungen per PR zu aktualisieren.
articleKind: implementation
---

Beginnen Sie Sveltia CMS in Astro mit häufig bearbeiteten Artikeln und prüfen Sie Bildspeicher, öffentliche URLs und Neuladen bei Konflikten. Trennen Sie die Basis aus [Sveltia CMS: Getting Started](https://sveltiacms.app/en/docs/start) von eigener Authentifizierung und Speicherproxy. Die historischen OAuth-Schritte unterscheiden sich vom heutigen Login.

## Einen Beitrag mit Bildern zeitlich planen

**2026-12-21** Acecore hat Sveltia CMS um eine [eigene Zeitplanung](https://github.com/acecore-systems/acecore-net/blob/main/publication/README.md) erweitert.

1. Laden Sie das Bild vorab hoch, fügen Sie es ein und prüfen Sie die Vorschau. Bild-Uploads und das Löschen von Dateien lassen sich nicht mit dem Beitrag planen.
2. Wählen Sie beim Speichern des japanischen Entwurfs „Veröffentlichung planen“ und geben Sie die Uhrzeit in japanischer Zeit an. Prüfen Sie das angezeigte Artikeldatum separat.
3. Prüfen Sie Text und Uhrzeit unter „Entwürfe und geplante Beiträge“. Zum Abbrechen wählen Sie vor Verarbeitungsbeginn „Zurück zum Entwurf“.

„Sofort veröffentlichen“ startet nach dem Speichern in `main` einen Build. Entwürfe und geplante Beiträge liegen in einem separaten Branch. In öffentlichen Repositories kann jeder ihn lesen. Speichern Sie dort keine vertraulichen Inhalte.

## Frühere Konfiguration

**Ergänzung vom 26. September 2026:** Die folgende Anmeldung über einen GitHub OAuth Worker beschreibt die ursprüngliche Einrichtung. Im im September zusammengeführten Code prüft die Unternehmenswebsite die AcecoreID-/Cloudflare-Access-Identität, die verknüpfte GitHub-ID und die Schreibberechtigung unmittelbar vor dem Speichern. Eine websiteeigene GitHub App schreibt weiterhin ins Repository, nachdem Pfade, Inhalte und aktueller HEAD geprüft wurden, und erstellt direkt einen Commit auf `main`. OpenAI Batch und Übersetzungs-PRs bleiben ein getrennter Weg. Siehe [zusammengeführtes PR #251](https://github.com/acecore-systems/acecore-net/pull/251).

Sveltia CMS ist nützlich, wenn eine statische Website eine Editieroberfläche erhalten soll, ohne Inhalte in eine externe Datenbank zu verschieben. Dieser Leitfaden beschreibt den Einbau in die Acecore-Astro-Website und die Korrekturen, die sich später aus echten PRs und Commits ergeben haben.

> **Aktualisiert am 28. Juli 2026:** CMS-Saves wurden zu diesem Zeitpunkt nach synchroner Prüfung direkt als einzelner `cms:`-Commit nach `main` geschrieben. GitHub OAuth prüft Editor und aktuelle Schreibberechtigung; eine nur für `acecore-net` installierte GitHub App führt Repository-Zugriffe aus. JSON-/Markdown-Schema, Bildsignatur, aktive HTML/URLs und erwarteter HEAD werden vor dem Schreiben geprüft.

Der Titel ist bewusst schlicht: **Sveltia CMS Einrichtungsleitfaden**. Es geht nicht um einen allgemeinen CMS-Vergleich, sondern um eine übertragbare Umsetzung.

## Wann Sveltia CMS passt

Sveltia CMS besitzt keine eigene Inhaltsdatenbank und stellt keine separate Content-API bereit. Es ist eine SPA im Browser, die Dateien im Repository über das GitHub Backend bearbeitet.

Es passt gut, wenn:

- Inhalte als Markdown oder JSON im Repository liegen
- Änderungen an Artikeln, Autoren, Tags und Seitentexten als Git-Diffs reviewbar bleiben sollen
- keine zusätzliche Datenbank oder Admin-Anwendung eingeführt werden soll
- Uploads unter `public/uploads` liegen können
- CMS-Saves die Veröffentlichung sofort starten sollen, während Codeänderungen weiter per Pull Request geschützt bleiben

Für komplexe Rollen, große Mediatheken, umfangreiche Freigabeprozesse oder Echtzeitdaten ist ein vollständiges Headless CMS sinnvoller.

## Gesamtarchitektur

```text
public/admin/index.html
  -> lädt @sveltia/cms per CDN

public/admin/config.yml
  -> definiert GitHub Backend, Collections und Medienordner

workers/sveltia-cms-auth
  -> Cloudflare Worker für GitHub OAuth

main branch
  -> einzige Quelle für die Produktion

CMS save proxy
  -> validiert Pfade und Inhalte und schreibt einen expected-HEAD cms:-Commit nach main

.github/workflows/submit-openai-translation-batch.yml
  -> bündelt Aktualisierungen der japanischen Quelle 15 Minuten lang und übergibt sie an OpenAI Batch
```

Die Admin-Seite ist nur der Anfang. Authentifizierung, Medienpfade, Preview-Branches, Übersetzungen und Merge-Strategie gehören zur CMS-Architektur.

## 1. Admin unter `public/admin` ablegen

In Astro wird `public` unverändert statisch ausgeliefert. Auch die Sveltia-CMS-Dokumentation nennt `public` als Static-Folder für Astro, Next.js, Nuxt, Remix und VitePress.

```html
<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="robots" content="noindex,nofollow" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CMS</title>
  </head>
  <body>
    <script src="https://unpkg.com/@sveltia/cms@0.191.1/dist/sveltia-cms.js"></script>
  </body>
</html>
```

Zusätzliche CSS-Dateien oder `type="module"` sind nicht nötig. Die UI-Styles stecken im JavaScript-Bundle.

Acecore nutzt manuelle Initialisierung für explizite Backend-Konfiguration. Der Veröffentlichungsbranch bleibt in jeder Umgebung `main`.

```javascript
CMS.init({
  config: {
    backend: {
      branch: "main",
    },
  },
});
```

## 2. GitHub Backend konfigurieren

Minimal braucht man `backend.name` und `backend.repo`. Für den Betrieb sollten Branch, OAuth und Commit-Messages ebenfalls feststehen.

```yaml
backend:
  name: github
  repo: owner/repository
  branch: main
  base_url: https://your-sveltia-cms-auth-worker.example.workers.dev
  api_root: /admin/api/github
  graphql_api_root: /admin/api/graphql
  auth_methods: [oauth]
  commit_messages:
    create: 'cms: create {{collection}} "{{slug}}"'
    update: 'cms: update {{collection}} "{{slug}}"'
    delete: 'cms: delete {{collection}} "{{slug}}"'
    uploadMedia: 'cms: upload "{{path}}"'
    deleteMedia: 'cms: delete media "{{path}}"'
```

`main` bleibt der Veröffentlichungsbranch. Reads und Saves laufen über einen Same-Origin-Proxy. Vor jedem Save prüft er die aktuelle Schreibberechtigung des GitHub-Users, verwendet für Repository-Zugriffe eine nur in `acecore-net` installierte GitHub App und validiert Änderungspfade, Inhalte sowie den aktuellen `main`-HEAD, bevor er genau einen Direct Commit erstellt.

Mit Stand vom 20. Juli 2026 ist Editorial Workflow in Sveltia CMS nicht implementiert. Die Decap-CMS-Einstellung `publish_mode: editorial_workflow` lässt Sveltia CMS nicht automatisch kurzlebige Branches oder PRs erstellen.

Ein dauerhafter Branch wie `cms-content` erfordert laufende Synchronisierung und erhöht das Risiko für Konflikte oder eine falsche Deployment-Quelle. Acecore hält `main` als einzige Quelle der Wahrheit und lehnt konkurrierende Updates mit `expectedHeadOid` ab.

## 3. OAuth Worker ergänzen

Ein Personal Access Token reicht zum Testen, ist aber kein gutes Mehrbenutzer-Setup. Acecore verwendet Sveltia CMS Authenticator auf Cloudflare Workers und setzt dessen URL als `base_url`.

Der Callback der GitHub OAuth App zeigt auf `/callback` des Workers. Der Worker erhält `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` und optional `ALLOWED_DOMAINS`.

Das ist getrennt von Turnstile: OAuth schützt den CMS-Login, Turnstile schützt Formulare oder APIs gegen Bots.

## 4. Medienordner früh festlegen

Sveltia CMS speichert interne Medien im Repository. Für Astro ist diese Zuordnung praktikabel:

```yaml
media_folder: public/uploads
public_folder: /uploads
```

Acecore hat diesen Punkt später in [PR #116](https://github.com/acecore-systems/acecore-net/pull/116) korrigiert. Speicherpfad und öffentliche URL sollten direkt bei der CMS-Einführung gemeinsam festgelegt werden.

## 5. Collections trennen

| collection | Ziel                           | Regel                                                |
| ---------- | ------------------------------ | ---------------------------------------------------- |
| `blog`     | `src/content/blog/*.md`        | Nur japanische Source-Artikel bearbeiten             |
| `authors`  | `src/content/authors/*.json`   | Autorenprofile und lokalisierte Namen bearbeiten     |
| `tags`     | `src/content/tags/*.json`      | Tags und lokalisierte Namen bearbeiten               |
| page text  | `src/i18n/source/ja/**/*.json` | Japanische Source-Texte für Seiten und UI bearbeiten |

Nicht alle übersetzten Markdown-Dateien müssen im CMS editierbar sein. Acecore behandelt Japanisch als kanonische Source und aktualisiert Übersetzungen über [Mehrsprachige Blogs mit Sveltia CMS betreiben](/de/blog/copilot-translation-pipeline/).

## 6. relation und select verwenden

Tags sollten über relation gewählt werden, nicht als Freitext.

```yaml
- name: tags
  label: Tags
  widget: relation
  collection: tags
  value_field: name
  display_fields: ["{{name}} ({{id}})"]
  search_fields: [name, id]
  multiple: true
  required: false
```

Dasselbe gilt für Autoren, Icons und Hinweisstile. Ein gutes CMS macht nicht nur Bearbeitung möglich, sondern verhindert kaputte Werte.

## 7. Japanische Source-JSONs editierbar machen

Feste Seitentexte lassen sich ebenfalls im CMS pflegen. Acecore bündelt sie unter `src/i18n/source/ja/**/*.json`.

Die Lehre: Nicht alle Felder auf einmal hinzufügen. `config.yml` wächst schnell. Besser mit Blog, Autoren, Tags, Hinweisen und häufig geänderten Seiten starten.

## 8. Writer-Zugang nur in Production bereitstellen

Client ID, Installation ID und Private Key der GitHub App werden nur in der Cloudflare-Pages-Production-Umgebung konfiguriert. Previews erhalten keine Writer-Zugangsdaten; Repository-Reads und -Writes bleiben dort deaktiviert. Inhalte werden ausschließlich über das Production-`/admin/` gespeichert und veröffentlicht, während Pages-Previews normalen Code- und Konfigurations-PRs dienen.

```javascript
CMS.init({
  config: {
    backend: {
      branch: "main",
    },
  },
});
```

## 9. Mit dem Save-Proxy prüfen und direkt veröffentlichen

Ein Same-Origin-Save-Proxy prüft den erlaubten Umfang und den Inhalt synchron und erstellt genau einen Commit auf `main`.

```yaml
backend:
  name: github
  repo: owner/repository
  branch: main
  api_root: /admin/api/github
  graphql_api_root: /admin/api/graphql
```

GitHub OAuth prüft direkt vor dem Save den Editor und dessen Schreibberechtigung. Ein kurzlebiges Installation-Token der nur für `acecore-net` installierten GitHub App übernimmt Repository-Lese- und Schreibzugriffe. Erlaubt sind nur freigegebene Inhalte und Bildformate; SVG und PDF werden abgewiesen.

Der Save verwendet den Start-HEAD als `expectedHeadOid`; konkurrierende Änderungen liefern 409. Bei verlorener GitHub-Antwort gilt der Save nur dann als erfolgreich, wenn Request-Marker, Parent-SHA, alle Pfade und Blob-SHAs übereinstimmen.

Der direkte Commit behält ein Subject wie `cms: create ...` oder `cms: update ...`. Derselbe GitHub-App-Push startet Pages Deployment und Übersetzungs-Task. Code, Schema, Workflows, CMS-Konfiguration und Übersetzungsdateien bleiben PR- und CI-pflichtig.

<figure class="article-diagram" data-layout="boundary" data-tone="violet" data-count="2" aria-labelledby="diagram-cms-selection-and-turnstile">
  <figcaption>
    <strong id="diagram-cms-selection-and-turnstile">CMS-Speicherungen und Codeänderungen nutzen getrennte Wege</strong>
    <span>Zulässige Inhalte und Bilder werden vor dem Speichern geprüft; Code und Konfiguration laufen über den üblichen PR/CI-Weg.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">1</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12l2 2 5-5"/></svg></span>
      <strong>CMS-Save-Proxy</strong>
      <span>Prüft erlaubte Inhalte und Bilder vor dem Commit; Konflikte erfordern ein erneutes Laden.</span>
    </li>
    <li>
      <span class="article-diagram__symbol"><span aria-hidden="true">2</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 4v6a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3v4"/><path d="M18 4v3a3 3 0 0 1-3 3H9a3 3 0 0 0-3 3v7"/></svg></span>
      <strong>Üblicher PR/CI-Weg</strong>
      <span>Code, Schema, Workflows und Übersetzungen bleiben außerhalb des CMS-Pfads.</span>
    </li>
  </ol>
</figure>

## 10. Übersetzung nur durch CMS-Commits auslösen

[PR #98](https://github.com/acecore-systems/acecore-net/pull/98) fügte `--cms-only` hinzu, damit Push-basierte Übersetzungs-Tasks nur auf CMS-Commits reagieren.

```javascript
function isCmsCommitSubject(subject) {
  return /^cms: (create|update|delete) /.test(subject || "");
}
```

`cms:` ist ein Workflow-Vertrag, kein dekoratives Präfix.

## 11. Eigenes CSP für `/admin`

Die Admin-App verbindet sich mit CDN, GitHub API, OAuth Worker und blob URLs. Daher trennt Acecore die CSP für `/admin/*` und setzt diesen Bereich auf `noindex`.

## Turnstile trennen

Die alte Fassung mischte CMS und Cloudflare Turnstile. Das war thematisch unscharf.

Sveltia CMS betrifft GitHub Backend, OAuth, Collections, Medien und PRs. Turnstile betrifft Bot-Schutz für Formulare oder APIs. Beides unterstützt sicheren Betrieb, liegt aber auf unterschiedlichen Ebenen.

## Lessons Learned aus PRs und Commits

- Wenn das CMS wechselt, müssen Artikel und interne Links mitziehen.
- OAuth ist Teil des echten Setups, kein späteres Extra.
- Medienpfade sollten vor den Uploads feststehen.
- `config.yml` sollte schrittweise wachsen.
- `cms:` ist ein Automatisierungsvertrag.
- Writer-Zugangsdaten liegen nur in Production; Preview dient ohne Repository-Zugriff normalen Code- und Konfigurations-PRs.

## Minimaler Startpunkt

```text
public/admin/index.html
public/admin/config.yml
public/admin/init.js
public/admin/runtime-config.js
```

Danach folgen Autoren-Relationen, Tag-Relationen, Bilder, Source-JSONs, synchrone Direct-Publish-Prüfung und Übersetzungs-Tasks.

## CMS-Umfang — Lokaler Test

In einem leeren Ordner als `check.mjs` speichern und `node check.mjs` ausführen. Node.js 24.24.0 genügt.

```js
const paths = [
  "src/content/blog/news.md",
  "src/content/blog/en/news.md",
  "src/pages/home.astro",
];
for (const path of paths) {
  console.log(
    path,
    /^src\/content\/blog\/[a-z0-9-]+\.md$/.test(path) ? "article" : "review",
  );
}
```

**Geprüfte Ausgabe (2026-12-21)**

```text
src/content/blog/news.md article
src/content/blog/en/news.md review
src/pages/home.astro review
```

Normalisierte Git-Pfade prüfen. Bei Übersetzungen oder Vorlagen die CMS-Auswahl einschränken und Rechte gesondert prüfen.

## Referenzen

- [Sveltia CMS Getting Started](https://sveltiacms.app/en/docs/start)
- [Sveltia CMS GitHub Backend](https://sveltiacms.app/en/docs/backends/github)
- [Sveltia CMS Editorial Workflow (nicht implementiert)](https://sveltiacms.app/en/docs/workflows/editorial)
- [Sveltia CMS Internal Media Storage](https://sveltiacms.app/en/docs/media/internal)
- [Sveltia CMS Manual Initialization](https://sveltiacms.app/en/docs/api/initialization)
- [Sveltia CMS Authenticator](https://github.com/sveltia/sveltia-cms-auth)

## Fazit

Sveltia CMS lässt sich leicht unter `public/admin` ablegen. Für Produktion müssen aber Branch, OAuth, Medienordner, Source-Sprache, Übersetzungs-Workflow und Merge-Strategie geklärt sein. Dann bleibt eine Astro-Website statisch und leichtgewichtig, bekommt aber einen brauchbaren Inhaltsprozess.
