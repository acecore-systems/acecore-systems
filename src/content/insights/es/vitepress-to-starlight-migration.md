---
title: "Migrar VitePress a Starlight: revisar Markdown, URLs y Mermaid"
description: "Decida si unificar documentación con Astro y revise ubicación de Markdown, frontmatter, URLs antiguas, renderizado de Mermaid y dependencia del CDN, con un ejemplo de marzo de 2026."
date: 2026-03-15T00:00
author: gui
tags: ["Tecnología", "Astro", "Starlight"]
image: "/images/insights/covers/vitepress-to-starlight-migration-cover-v2.webp"
processFigure:
  title: Flujo de la migración
  steps:
    - title: Análisis del estado actual
      description: Revisión de la configuración VitePress + UnoCSS.
      icon: i-lucide-search
    - title: Introducción de Starlight
      description: Reestructuración del proyecto con Astro + Starlight.
      icon: i-lucide-star
    - title: Migración de contenido
      description: Ajuste de ubicación de archivos Markdown y frontmatter.
      icon: i-lucide-file-text
    - title: Mermaid vía CDN
      description: Eliminación de dependencias de plugins y renderizado de diagramas vía CDN.
      icon: i-lucide-git-branch
compareTable:
  title: Comparación antes y después de la migración
  before:
    label: VitePress + UnoCSS
    items:
      - SSG basado en Vue
      - Estilizado con UnoCSS
      - Mermaid funciona mediante plugin
      - Stack técnico diferente al proyecto Astro
  after:
    label: Astro + Starlight
    items:
      - SSG basado en Astro
      - Estilizado integrado en Starlight
      - Mermaid funciona vía CDN
      - Framework unificado con el sitio principal
faq:
  title: Preguntas frecuentes
  items:
    - question: ¿Cuáles son las ventajas de migrar de VitePress a Starlight?
      answer: Si el sitio principal usa Astro, unificar el framework mejora el costo de aprendizaje, la gestión de dependencias y la consistencia de configuración. Además, se puede unificar el pipeline de build.
    - question: ¿Cómo se muestran los diagramas de Mermaid?
      answer: "Cargamos Mermaid desde jsdelivr y pasamos definiciones a los elementos destino. Esto elimina su dependencia npm, pero disponibilidad del CDN y compatibilidad requieren comprobación."
    - question: ¿Cuánto trabajo implica la migración?
      answer: El trabajo principal es la conversión de la estructura de directorios (docs/ → src/content/docs/) y el ajuste del frontmatter. Como el contenido en sí es Markdown, se reutiliza directamente, por lo que se completa en un tiempo relativamente corto.
lastUpdated: "2026-12-21T09:45:00+09:00"
articleKind: implementation
---

En este artículo resumimos los pasos para migrar un sitio de documentación creado con VitePress a Astro + Starlight. Cuando el sitio principal funciona con Astro, unificar la documentación también en Starlight simplifica la operación. También presentamos la migración de diagramas Mermaid a CDN.

## Comprobar compatibilidad en una página antes de migrar

Mueva primero una página con títulos, enlaces internos, código y Mermaid; compare URLs y diagramas. Importar desde CDN no convierte necesariamente un bloque Markdown en destino Mermaid. El renderizado debe pasar definiciones a elementos class="mermaid"; revise el HTML generado antes de migrarlo todo.

[Starlight：Especificaciones de Markdown y HTML](https://starlight.astro.build/guides/authoring-content/)

## ¿Por qué unificar el framework?

Cuando el sitio principal y el sitio de documentación usan frameworks diferentes, surgen los siguientes problemas:

- **Duplicación del costo de aprendizaje**: Es necesario conocer las especificaciones tanto de VitePress como de Astro
- **Dispersión de dependencias**: Gestión de actualizaciones de paquetes npm en dos sistemas
- **Inconsistencia de configuración**: Mantenimiento individual de ESLint, Prettier, configuraciones de despliegue, etc.

Al unificar con Astro + Starlight, se pueden compartir patrones de archivos de configuración y conocimientos de resolución de problemas.

## Pasos de migración de VitePress a Starlight

### 1. Conversión de la estructura del proyecto

VitePress coloca los documentos en el directorio `docs/`, mientras que Starlight los coloca en `src/content/docs/`.

```
# Antes (VitePress)
docs/
  pages/
    index.md
    business-overview.md
    market-analysis.md

# Después (Starlight)
src/
  content/
    docs/
      index.md
      business-overview.md
      market-analysis.md
```

### 2. Ajuste del frontmatter

El formato del frontmatter difiere ligeramente entre VitePress y Starlight. Se migró la configuración de `sidebar` de VitePress al campo `sidebar` del frontmatter.

```yaml
# Frontmatter de Starlight
---
title: Resumen del negocio
sidebar:
  order: 1
---
```

### 3. Configuración de astro.config.mjs

```javascript
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  integrations: [
    starlight({
      title: "Plan de negocios Acecore",
      defaultLocale: "ja",
      sidebar: [
        {
          label: "Plan de negocios",
          autogenerate: { directory: "/" },
        },
      ],
    }),
  ],
});
```

### 4. Eliminación de UnoCSS

En el entorno de VitePress se aplicaban estilos personalizados con UnoCSS, pero Starlight incluye estilos predeterminados suficientes. Se eliminó `uno.config.ts` y los paquetes relacionados, reduciendo las dependencias.

## Marcadores antiguos — Prueba local

Guarda el código como `check.mjs` en una carpeta vacía y ejecuta `node check.mjs`. Basta con Node.js 24.24.0.

```js
const output = new Set(["/guide/", "/intro/"]);
const redirects = new Map([["/start", "/intro/"]]);
for (const old of ["/guide/", "/start", "/faq"]) {
  const path = redirects.get(old) ?? old;
  console.log(old, output.has(path) ? path : "missing");
}
```

**Salida comprobada (2026-12-21)**

```text
/guide/ /guide/
/start /intro/
/faq missing
```

Para faq comprueba contenido y redirección. Regenera la lista y prueba ambas URL con una página con diagramas y enlaces. Comprueba la lectura sin gráficos. Los complementos afectan al plazo.

## Migración de diagramas Mermaid a CDN

Los documentos usaban `vitepress-plugin-mermaid`. Elegimos CDN en Starlight para unificar dependencias. Consulte la [lista oficial de plugins](https://starlight.astro.build/resources/plugins/): CDN no es la única opción.

Por ello, se cambió a cargar Mermaid desde CDN en el lado del navegador.

### Implementación

Se añade el script CDN de Mermaid al head personalizado de Starlight.

```javascript
// astro.config.mjs
starlight({
  head: [
    {
      tag: "script",
      attrs: { type: "module" },
      content: `
        import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11.16.0/dist/mermaid.esm.min.mjs'
        mermaid.initialize({ startOnLoad: true })
      `,
    },
  ],
});
```

El bloque siguiente define un diagrama; también hace falta llevarlo a los [elementos destino de Mermaid](https://mermaid.js.org/intro/):

````markdown
```mermaid
graph TD
    A[Plan de negocios] --> B[Análisis de mercado]
    A --> C[Estrategia de ventas]
    A --> D[Plan financiero]
```
````

### Ventajas del método CDN

- **Cero dependencias de build**: No se necesita Mermaid como paquete npm
- **Fijar versión**: El ejemplo elige 11.16.0; usar CDN no actualiza automáticamente a la última versión
- **Sin necesidad de SSR**: Se renderiza en el navegador, sin impacto en el tiempo de build

## Resultado de la migración

| Elemento              | Antes                    | Después                        |
| --------------------- | ------------------------ | ------------------------------ |
| Framework             | VitePress 1.x            | Astro 6 + Starlight            |
| CSS                   | UnoCSS                   | Integrado en Starlight         |
| Mermaid               | vitepress-plugin-mermaid | CDN (jsdelivr)                 |
| Directorio de build   | `docs/.vitepress/dist`   | `dist`                         |
| Destino de despliegue | Cloudflare Pages         | Cloudflare Pages (sin cambios) |

La unificación del framework permite compartir patrones de configuración de `astro.config.mjs` y configuraciones de despliegue entre múltiples proyectos.
