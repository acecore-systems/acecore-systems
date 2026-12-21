---
title: "Guía de implementación de Cloudflare Vectorize: sincroniza HTML público de forma segura"
description: "Una guía detallada para crear el corpus desde HTML público, mantener Pagefind disponible y operar una sincronización segura con Vectorize."
date: 2026-07-31T12:00
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
tags:
  ["Tecnología", "Cloudflare", "Vectorize", "Workers AI", "Búsqueda interna"]
image: /images/insights/vectorize-safe-sync-hero.webp
callout:
  type: tip
  title: Vectorize es una base para buscar por significado, no solo por palabras
  text: "La base de datos vectorial de Cloudflare puede devolver páginas publicadas con un significado cercano a una pregunta aunque las palabras clave no coincidan exactamente. Su valor está en complementar la búsqueda actual con paráfrasis e información relacionada, no en sustituirla."
processFigure:
  eyebrow: Vectorize rollout
  title: Del HTML publicado a una búsqueda relacionada segura
  description: "En lugar de insertar directamente el source editable, usamos como referencia el HTML que realmente se publica y el commit desplegado."
  variant: inline
  steps:
    - title: Hacer build del HTML publicado
      description: "Generar HTML estático que refleje canonical, locale y noindex."
      icon: i-lucide-file-code-2
      accent: slate
    - title: Generar el corpus de forma determinista
      description: "Dividir el cuerpo en chunks y añadir ID derivados del content hash y metadata de auditoría."
      icon: i-lucide-boxes
      accent: brand
    - title: Verificar la UI en Preview
      description: "Mantener allí desactivada la búsqueda semántica y comprobar el fallback de Pagefind tras enviar la consulta y el aviso visible."
      icon: i-lucide-flask-conical
      accent: amber
    - title: Sincronizar el commit publicado con Production
      description: "Comparar el build marker con la corpus version y habilitar la función solo después de que las mutations hayan convergido."
      icon: i-lucide-shield-check
      accent: emerald
compareTable:
  title: La búsqueda y la sincronización necesitan políticas de fallo distintas
  before:
    label: Depender de Vectorize para todo
    items:
      - "Si se detiene AI, Vectorize o D1, deja de funcionar toda la búsqueda interna"
      - "Las diferencias entre el borrador del CMS y la página publicada aparecen directamente en los resultados"
      - "Una configuración errónea del script de sincronización puede modificar otro entorno o una gran cantidad de vectors"
      - "Es fácil considerar terminada la adopción cuando se hace merge del código"
  after:
    label: Búsqueda fail-soft y sincronización fail-closed
    items:
      - "Probar Vectorize al enviar la consulta y recurrir a Pagefind si falla o no hay resultados"
      - "Crear el corpus desde el HTML publicado para reflejar canonical, noindex y locale"
      - "Validar la allowlist de Production, la tasa de eliminación, el commit publicado y la finalización de las mutations antes y después de sincronizar"
      - "Registrar por separado la implementación, la validación local, la verificación de UI en Preview y el funcionamiento en Production"
statBar:
  items:
    - value: "Buscar por significado"
      label: Encontrar más allá de las palabras exactas
      description: "Las preguntas y paráfrasis pueden llegar a páginas públicas cercanas a la intención."
      icon: i-lucide-git-branch
    - value: "Dos búsquedas"
      label: Pagefind y Vectorize
      description: "Se conserva la búsqueda normal y se añade la relacionada solo cuando aporta valor."
      icon: i-lucide-database
    - value: "HTML publicado"
      label: Buscar lo que ve el lector
      description: "El corpus usa páginas públicas, no borradores ni pantallas de administración."
      icon: i-lucide-test-tube-2
    - value: "Despliegue gradual"
      label: Comprobar antes de publicar
      description: "Se verifica la UI en Preview y la sincronización se limita a Production."
      icon: i-lucide-badge-check
checklist:
  title: Comprobaciones antes de adoptar Vectorize en el siguiente sitio
  items:
    - text: "Mantener la búsqueda existente por palabras clave para conservar la ruta de búsqueda cuando Vectorize no esté disponible"
      checked: true
    - text: "Comparar la salida real del embedding model con las dimensions y el metric del index"
      checked: true
    - text: "Generar el corpus desde el HTML publicado y excluir noindex, canonical externos y pantallas de administración"
      checked: true
    - text: "Usar ID derivados del content hash para no volver a generar embeddings de chunks sin cambios"
      checked: true
    - text: "Desactivar la búsqueda semántica de este sitio en Preview y limitar Vectorize, D1 y los permisos de sincronización a Production"
      checked: true
    - text: "Confirmar que el upsert terminó antes de hacer delete y exigir aprobación explícita para eliminaciones grandes"
      checked: true
    - text: "Proteger la API de búsqueda con límites para body, query, locale, origin y rate limit, además de un kill switch"
      checked: true
    - text: "Sincronizar con Production solo un despliegue cuyo commit publicado coincida con la corpus version"
      checked: true
    - text: "Registrar por separado los estados implementado, validado localmente, verificado en Preview y activo en Production"
      checked: true
linkCards:
  - href: /insights/cloudflare-vectorize-implementation-guide/
    title: Comprender primero las funciones de Vectorize y RAG
    description: "Una introducción breve a la búsqueda semántica, RAG y las condiciones necesarias para respuestas con fuentes."
    icon: i-lucide-route
  - href: https://developers.cloudflare.com/vectorize/
    title: Documentación oficial de Cloudflare Vectorize
    description: "Permite consultar las especificaciones vigentes de index, binding, query y metadata filtering."
    icon: i-lucide-book-open
  - href: https://developers.cloudflare.com/vectorize/platform/limits/
    title: Limits actuales de Vectorize
    description: "Los límites de batch, topK, metadata y cantidad de vectors pueden cambiar, por lo que deben revisarse durante la implementación."
    icon: i-lucide-gauge
  - href: /insights/astro-cloudflare-site-architecture/
    title: Arquitectura general de un sitio Astro y Cloudflare
    description: "Una guía para decidir en qué capa ubicar el HTML estático, Pages Functions, D1 y la búsqueda."
    icon: i-lucide-layers-3
faq:
  title: Preguntas frecuentes
  items:
    - question: ¿Pagefind deja de ser necesario al introducir Vectorize?
      answer: "Lo mantuvimos. Pagefind es la búsqueda normal de baja dependencia que se genera desde el HTML estático, mientras que Vectorize actúa como búsqueda auxiliar de paráfrasis y conceptos relacionados. La búsqueda normal puede seguir disponible aunque AI o Vectorize fallen."
    - question: ¿D1 o R2 son obligatorios para adoptar Vectorize?
      answer: "No. D1 puede aplicar rate limit a una API de búsqueda y R2 puede guardar texto fuente o archivos generados, pero ninguno es un almacenamiento obligatorio de Vectorize. El texto original puede estar en HTML publicado, JSON, D1, R2 u otra ubicación elegida según los requisitos."
    - question: ¿Cómo se gestionan el embedding model y las dimensions en la implementación actual?
      answer: "El embedding model, las dimensions y el metric se gestionan como un único contrato. Al cambiar de modelo, hay que comprobar el output shape real y migrar a otro index; nunca se mezclan vectors de dimensions distintas en un mismo index. Como la configuración del index no puede cambiarse después de crearlo, hay que comprobar la especificación oficial vigente y la salida real antes de crear uno."
    - question: ¿Cuándo se considera terminada la adopción?
      answer: "Un merge o un test local no bastan. En Preview comprobamos Pagefind y el fallback de la UI; en Production comprobamos la coincidencia entre el commit publicado y el corpus, la sincronización del index, la convergencia de mutations, la búsqueda relacionada, el rate limit y el procedimiento de detención antes de registrarlo como activo."
articleKind: implementation
---

> Al fallar la obtención del texto de Pages para el chat público, se guardó texto del corpus público en metadatos de Vectorize, manteniendo límites de fuente, idioma y cantidad. Solo se incluye contenido público. Comprobar respuestas JSON y SSE y evaluar la calidad son verificaciones distintas. [Portal PR #237](https://github.com/acecore-systems/aceserver-portal/pull/237) · [WIKI PR #143](https://github.com/acecore-systems/aceserver-wiki/pull/143)

Para probar sincronización incremental, regenera el corpus con HTML público idéntico y verifica que no haya altas ni bajas sin cambios. Después prueba un pequeño cambio de artículo y comprueba mutaciones y búsqueda con [Cloudflare Vectorize: API](https://developers.cloudflare.com/vectorize/reference/client-api/). Define los umbrales de eliminación aparte de los límites del producto.

> **Actualización del 26 de septiembre de 2026:** La búsqueda de Acecore Systems usa Cloudflare Workers AI BGE-M3 y un índice Vectorize específico de 1024 dimensiones. Cambiar el modelo exige reconstruir el corpus y el índice. Sigue vigente el enfoque de sincronizar el HTML publicado y conservar Pagefind.

## Primero: ¿qué es Cloudflare Vectorize?

Cloudflare Vectorize es la base de datos vectorial de Cloudflare. Guarda **embeddings** —representaciones numéricas de las características y el significado de texto, imágenes y otros datos— y busca información cuyo significado se acerca a una entrada. Como explica la [visión general oficial](https://developers.cloudflare.com/vectorize/), sirve para búsqueda semántica, recomendaciones, clasificación y la capa de recuperación de futuras aplicaciones RAG.

La búsqueda normal por palabras clave es excelente para encontrar rápidamente una página que contiene un nombre de producto, un nombre propio o un código de error. Vectorize ayuda cuando las palabras no coinciden exactamente. Una consulta como «quiero mejorar mi sitio» puede llevar a una página sobre soporte continuo de operaciones web o asesoría técnica aunque la redacción sea distinta.

> Vectorize no es por sí solo un chatbot que genera respuestas. Es una base de búsqueda que selecciona páginas publicadas relevantes y sus URL. Si después se añade IA generativa, esos resultados pueden ser la capa de evidencia de la respuesta.

## ¿Qué mejora al añadirlo?

- **Encuentra paráfrasis y preguntas**: los lectores no necesitan conocer los términos exactos del sitio para llegar a una página cercana a su intención.
- **Conecta conocimiento relacionado entre contenidos**: artículos, FAQ y páginas de servicios con redacciones distintas pueden descubrirse por su similitud.
- **Refuerza la búsqueda existente en vez de sustituirla**: si se usa solo para una acción explícita de «buscar información relacionada» y se conserva la búsqueda por palabras clave, mejora la encontrabilidad sin rehacer toda la UI.
- **Permite reutilizar la capa de recuperación**: devolver la página original y su URL sirve después para respuestas de IA con citas, artículos relacionados o recomendaciones.

La búsqueda semántica no es magia. Su calidad depende de un corpus público bien seleccionado, un embedding model adecuado y la evaluación de resultados reales. No debe sustituir la búsqueda normal de nombres de producto o códigos exactos.

## Primero, superponerla a la búsqueda existente

En una adopción inicial, lo más accesible es conservar la búsqueda actual por palabras clave y llamar a Vectorize solo cuando el lector pide explícitamente información relacionada.

1. Usar Pagefind u otra búsqueda normal para nombres de productos, nombres propios y términos cortos exactos.
2. Usar la búsqueda relacionada de Vectorize para preguntas, paráfrasis y temas cercanos.
3. Mantener disponible la búsqueda normal si falla el embedding provider o Vectorize.

Este es el valor y el alcance que conviene juzgar primero. Después, el artículo convierte esas decisiones en prácticas de implementación y operación reutilizables en Astro, Cloudflare Pages y otros sitios estáticos.

> **Una configuración inicial práctica:** Desactivar la búsqueda de Vectorize de este sitio en la Pages Preview habitual con `SEARCH_ENABLED=false` y limitar los bindings de Vectorize/D1 y la sincronización automática a Production. Preview sirve para verificar la UI y el fallback de Pagefind; en Production se sincroniza solo un corpus generado desde el commit publicado. Las solicitudes a la API compartida de búsqueda en red siguen una ruta aparte. Así, permisos y datos experimentales no llegan a la búsqueda en vivo.

Al planificar la adopción de Vectorize, queda claro que no basta con «crear embeddings y llamar a `query()`». Hay que decidir cómo construir el contenido de búsqueda, cómo desactivar la búsqueda de Vectorize de este sitio en Preview mientras se protege Production, cómo evitar eliminaciones masivas por una sincronización incorrecta y si las páginas publicadas coinciden realmente con el index. En operación real, el diseño que rodea la llamada a la API de Vectorize es más importante que la propia llamada.

## Conclusión: búsqueda fail-soft; sincronización y publicación fail-closed

El principio más reutilizable fue aplicar políticas de fallo diferentes a la búsqueda para usuarios y a la sincronización para operadores.

| Área                        | Política de fallo | Motivo                                                                                                                      |
| --------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Búsqueda interna normal     | fail-soft         | Seguir buscando con Pagefind aunque Vectorize esté detenido                                                                 |
| API de búsqueda relacionada | fail-soft         | Cerrar el error rápidamente sin afectar los resultados normales                                                             |
| Generación del corpus       | fail-closed       | No generar si las páginas, el locale, la cantidad o la metadata no son válidos                                              |
| Sincronización del index    | fail-closed       | No modificar si no se pueden verificar el entorno, los ID existentes, la tasa de eliminación y las mutations                |
| Habilitación en Production  | fail-closed       | Habilitar solo cuando coincidan el commit publicado y el corpus y converjan la sincronización y las mutations de Production |

Así se cumplen a la vez dos objetivos: «la búsqueda del sitio sigue disponible cuando falla la búsqueda con AI» y «una sincronización dudosa no modifica ni un solo registro».

## Decide primero estas cuatro cosas

Antes de elegir un provider o un nombre de index, decide estos cuatro puntos. El resto de la arquitectura será mucho más fácil de escoger.

| Decisión                    | Primera elección accesible                              | Motivo                                                                           |
| --------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Objetivo del lector         | «Encontrar páginas relacionadas»                        | Permite evaluar la calidad de búsqueda antes de añadir generación de respuestas. |
| Entrada de búsqueda         | Vectorize al enviar; Pagefind si falla                  | Mantiene claros el envío de datos y el fallback.                                 |
| Fuente de verdad del corpus | HTML publicado                                          | Los borradores y las pantallas de administración no llegan a los resultados.     |
| Flujo de publicación        | Verificar la UI en Preview; sincronizar solo Production | Permisos y datos de prueba no llegan a la búsqueda en vivo.                      |

Cuando estas cuatro preguntas tienen respuesta, el embedding provider, D1, R2 o la generación de respuestas pueden elegirse después según los requisitos.

## Repartir funciones en lugar de sustituir Pagefind

El objetivo de introducir Vectorize no era descartar la búsqueda existente.

Pagefind crea un index estático a partir del HTML ya compilado y busca dentro del navegador. Funciona bien como búsqueda normal de términos explícitos, como nombres de productos, servicios y nombres propios, y no depende del estado de un embedding provider ni de Vectorize.

Vectorize resulta útil cuando la frase buscada no coincide exactamente con el cuerpo o cuando se quiere encontrar una página a partir de un concepto relacionado. Sin embargo, necesita generar embeddings y ejecutar una Vectorize query, por lo que también hay que considerar la latencia, los errores y el uso del servicio externo.

Por eso también separamos el comportamiento de la UI.

1. No buscar mientras se escribe; llamar a la API solo al enviar la consulta
2. Ejecutar Pagefind si la búsqueda relacionada falla o no devuelve resultados
3. Configurar un timeout corto en la API
4. Absorber los fallos de la API con el fallback de Pagefind
5. Permitir que el kill switch detenga solo la búsqueda relacionada

El modal de búsqueda actual no busca mientras se escribe. Solo al ejecutar «Buscar» se envía el término a la API de búsqueda de este sitio, como explica la interfaz. Cloudflare Workers AI `@cf/baai/bge-m3` lo convierte en un embedding para compararlo con la información pública del sitio en Vectorize. Si la búsqueda relacionada falla o no devuelve resultados, Pagefind se ejecuta en el navegador como fallback. Después, el término también puede enviarse a la API de búsqueda compartida de Acecore (acecore.net) para mostrar información pública de sitios relacionados. La interfaz pide no introducir datos personales ni confidenciales.

Con esta arquitectura, Vectorize amplía la experiencia de búsqueda sin convertirse en un punto único de fallo para toda la búsqueda.

<figure class="article-diagram" data-layout="branches" data-tone="violet" data-count="3" aria-labelledby="diagram-cloudflare-vectorize-safe-implementation">
  <figcaption>
    <strong id="diagram-cloudflare-vectorize-safe-implementation">Separar los resultados de búsqueda de los fallos de recuperación</strong>
    <span>El fallback de búsqueda estática no fundamenta una respuesta externa. La condición de parada solo se revisó en código/PR; el uso en producción no está verificado.</span>
  </figcaption>
  <ol class="article-diagram__nodes">
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">1</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M16 16l5 5"/>
        </svg>
      </span>
      <strong>Clasificar la respuesta</strong>
      <span>Distinguir resultados, cero resultados válido, fallos o respuestas no 2xx y datos mal formados.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">2</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h5"/>
        </svg>
      </span>
      <strong>Interfaz de búsqueda del sitio</strong>
      <span>El fallback estático de Pagefind pertenece a la búsqueda del sitio; no lo uses como fundamento de una respuesta externa.</span>
    </li>
    <li>
      <span class="article-diagram__symbol">
        <span aria-hidden="true">3</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M5 5h14v14H5z M9 9v6 M15 9v6"/>
        </svg>
      </span>
      <strong>Decisión sobre respuestas externas</strong>
      <span>Cero resultados no aportan fundamento. Ante fallos o datos inválidos, se retiene la respuesta; el uso en producción no está verificado.</span>
    </li>
  </ol>
</figure>

## Generar el corpus desde el HTML publicado, no desde borradores del CMS

Una de las diferencias más importantes entre sitios fue decidir cuál debía ser la fuente de verdad de la búsqueda.

Si se insertan directamente borradores del CMS o Markdown en el corpus, pueden diferir de las páginas que ven los usuarios.

- Puede incluirse contenido `draft` o `noindex`
- Pueden permanecer páginas con canonical externo
- Puede mezclarse texto repetido del layout o de la UI de administración
- No se reflejan title, description y URL que aparecen solo después de transformar el contenido
- Los límites de locale pueden volverse ambiguos en sitios multilingües

Por eso leímos el HTML generado después del build de Astro y aplicamos las condiciones de publicación antes de crear el corpus.

Para un sitio en japonés, un punto de partida manejable es incluir solo las páginas que cumplen estas condiciones.

- Tienen un canonical same-origin
- Su `lang` es japonés
- No incluyen `noindex`
- No son `/admin`, `/api`, una página 404 ni una página de envío completado
- Permiten excluir elementos ajenos al cuerpo, como navegación y elementos con `data-vectorize-ignore`
- Tienen una URL root-relative publicada y un title

Dividimos el cuerpo en chunks con un objetivo de 850 caracteres, un máximo de 1,200 y un overlap de 120. Estos valores no son una respuesta universal, sino parámetros operativos elegidos para la longitud de estas páginas y su contenido en japonés. En otro sitio deben ajustarse tras evaluar la estructura documental y los resultados de búsqueda reales.

## Hacer determinista la sincronización incremental con content hash

Si los vector ID son números secuenciales o UUID generados durante la ejecución, regenerar el mismo corpus produce ID diferentes para todos los registros. En ese caso hay que volver a generar embeddings incluso para contenido sin cambios y eliminar en masa los ID anteriores.

En su lugar, generamos SHA-256 a partir del locale, la URL publicada, el número del chunk y el cuerpo. De ese valor derivamos de forma determinista tanto el ID como la corpus version.

```js
const identity = [locale, url, String(chunkIndex), text].join("\u001f");
const digest = sha256(identity);

const vector = {
  id: `v1-${digest.slice(0, 48)}`,
  text,
  metadata: {
    locale,
    url,
    chunkIndex,
    contentHash: digest,
  },
};
```

Durante la sincronización se comparan los ID esperados con los ID actuales del index.

- Generar embeddings y hacer upsert de los ID presentes solo en el conjunto esperado
- Hacer skip de los ID presentes en ambos conjuntos porque no cambiaron
- Tratar como candidatos de eliminación los ID presentes solo en el index
- Detenerse antes de cualquier mutation si aparece un ID fuera del espacio administrado `v1-`

Así, el mismo contenido publicado produce el mismo corpus y resulta más fácil explicar la causa de cada diferencia.

## Fijar el embedding model y la configuración del index como un contrato

El proveedor y el modelo de embeddings se eligen según los idiomas, la calidad de búsqueda, la latencia y el coste. Acecore Systems utiliza actualmente [Workers AI `@cf/baai/bge-m3`](https://developers.cloudflare.com/workers-ai/models/bge-m3/) con un índice cosine específico de 1024 dimensiones. Si se adopta otro modelo, se comprueba su salida real y se migra a un índice separado para la nueva configuración. No se mezclan vectores de distintas dimensiones en un mismo índice.

Lo importante no es el nombre del model, sino mantener el mismo contrato en cuatro lugares.

| Ubicación                | Valores fijos                       |
| ------------------------ | ----------------------------------- |
| corpus metadata          | model, dimensions, metric           |
| Vectorize index          | dimensions, metric                  |
| API de búsqueda          | model, embedding length             |
| Script de sincronización | model permitido, dimensions, metric |

Como explica la guía [Create indexes](https://developers.cloudflare.com/vectorize/best-practices/create-indexes/) de Cloudflare, las dimensions y el metric de un index no pueden cambiarse después de crearlo. Si la documentación del model es ambigua, no hay que crear el index por suposición: se deben comprobar la documentación vigente y la salida real.

Si se usa metadata filtering, el metadata index debe crearse antes de insertar los vectors. Los vectors insertados previamente no pasan a ser filtrables por el simple hecho de añadir después un metadata index; hay que hacer upsert de nuevo.

Los limits del producto también cambian. Reconfirmado el 31 de julio de 2026, Vectorize V2 admite batches de upsert de hasta 1,000 en Workers API y 5,000 en HTTP API. El límite normal de `topK` es 100, o 50 cuando se usa `returnValues: true` o `returnMetadata: "all"`. Durante la implementación siempre hay que volver a consultar los [limits actuales](https://developers.cloudflare.com/vectorize/platform/limits/) y la [client API](https://developers.cloudflare.com/vectorize/reference/client-api/).

El tamaño de batch de sincronización y el `topK` de búsqueda deben quedar por debajo del máximo del producto, empezando por valores que se puedan reintentar y supervisar con seguridad. Los limits del producto y un tamaño operativo seguro son decisiones distintas.

## Hacer upsert, esperar la convergencia y solo entonces delete

Las operaciones insert, upsert y delete de Vectorize son asíncronas. Una respuesta correcta de la API no significa que el cambio ya aparezca en una query.

La sincronización segura sigue este orden.

1. Validar el corpus y la configuración del index
2. Recuperar todos los vector ID actuales mediante pagination
3. Calcular los destinos de upsert y los candidatos de eliminación
4. Ejecutar upsert por batches
5. Esperar hasta que cada `mutationId` devuelto alcance `processedUpToMutation`
6. Ejecutar delete solo después de que los upserts hayan convergido
7. Confirmar también la convergencia de las mutations de delete

La documentación de la [Vectorize API](https://developers.cloudflare.com/vectorize/reference/client-api/) de Cloudflare también indica que las mutations son asíncronas. En lugar de depender de un sleep de duración fija, hay que verificar la finalización mediante el mutation ID.

Además, añadimos estas condiciones de parada al script de sincronización.

- El nombre del index de destino no coincide exactamente con la allowlist del index de Production
- El proceso intenta crear automáticamente el Production index
- El valor de `--confirm-production` no coincide con el nombre del index de destino
- Las dimensions o el metric difieren del contrato
- El corpus contiene locale, URL, metadata o content hash no válidos
- La cantidad de source pages o vectors supera el límite esperado
- El index actual contiene un ID no administrado
- La eliminación superaría el 20% de los vectors actuales
- Se supera el límite de retry o el tiempo de espera de mutation

Incluso una eliminación grande intencionada se separa en un procedimiento de migración revisado aparte, sin hacer override en el workflow normal. Las ejecuciones normales por push o schedule no lo permiten.

## Usar un index de reemplazo ante una eliminación grande o un cambio de modelo

Una eliminación superior al 20 % no debe quedar dentro de la sincronización diferencial ordinaria. Ese 20 % no es un límite de producto de Cloudflare: es una barrera operativa que detiene el flujo habitual para revisión humana.

Cuando se esperaba eliminar el 21,3 % de los vectores de un index existente, no borramos directamente. Cambiamos a esta secuencia:

1. Crear un index de reemplazo que coincida con el nuevo contrato de modelo, dimensiones y métrica.
2. Sincronizar por completo el corpus publicado y comprobar la convergencia del conjunto de IDs y canaries con queries conocidas.
3. Cambiar el binding de Worker o Pages al index de reemplazo.
4. Verificar la API de búsqueda de Production, el fallback de la búsqueda ordinaria y el binding activo.
5. Eliminar el index antiguo solo con una aprobación explícita independiente.

Si aparece un problema después de eliminar, primero establezca `SEARCH_ENABLED=false` para detener solo la búsqueda relacionada y conservar la búsqueda ordinaria. Después recree y sincronice por completo el index de reemplazo, verifique las queries y cambie de nuevo el binding. Eliminar un index nunca debe ser la primera acción de rollback.

## Desactivar la búsqueda semántica de este sitio en Preview y hacer de Production el único destino de sincronización con privilegios altos

Separar Preview y Production durante la fase inicial ayudó a identificar permisos y condiciones de parada. Sin embargo, una Pages Preview normal no necesita bindings de Vectorize ni D1. La configuración actual mantiene `SEARCH_ENABLED=false`: Preview sirve para comprobar el fallback de Pagefind tras enviar la consulta y el diseño. Las solicitudes a la API compartida de búsqueda en red son independientes de esta configuración. Los bindings de Vectorize y D1, los tokens de sincronización y el Production Environment se limitan a Production.

Hay que separar estos elementos.

- Vectorize index
- Recursos auxiliares como D1
- Wrangler environment
- API token
- GitHub Environment
- Concurrency del workflow de sincronización
- Repository variable de habilitación
- Kill switch

Limitamos los tokens de sincronización a Vectorize Read / Write para la Cloudflare account de destino y los separamos de las claves API usadas para otros fines. Production solo se ejecuta desde el `main` protegido y pasa por un reviewer de GitHub Environment.

Esto introduce un trade-off operativo. Si Production Environment tiene required reviewer, las sincronizaciones iniciadas por schedule también pueden quedar esperando aprobación. Antes de añadir cron, hay que decidir si solo se aprueba la primera publicación, si se aprueba cada sincronización periódica o si el trabajo programado se separa en otro job.

## Sincronizar con Production solo el corpus del commit publicado

El `main` de GitHub y el commit que Cloudflare Pages publica en ese momento no siempre coinciden. Justo después de un push, el build puede seguir en curso; o el deployment puede haber fallado y el commit anterior continuar publicado.

Por eso, para sincronizar Production colocamos un build marker en el sitio publicado y verificamos lo siguiente.

- El commit del marker es un Git SHA de 40 caracteres
- Ese commit existe en el repository
- Es un ancestro del `main` protegido
- Al hacer checkout de ese commit se puede regenerar el corpus
- La corpus version del marker coincide con el resultado regenerado
- El mismo commit sigue publicado inmediatamente antes de la mutation

La condición de finalización es un deployment de Cloudflare Pages conectado al GitHub repository. No usamos como referencia para Production artefactos publicados temporalmente desde local o con Direct Upload.

Esto evita desajustes como sincronizar un corpus nuevo con un sitio antiguo o mostrar en los resultados contenido de un commit cuyo deployment falló.

## ¿Hace falta compilar en cada revisión?

Si coinciden la versión publicada y la indexada, puede evitarse la compilación. Así lo hace [la revisión periódica de Acecore](https://github.com/acecore-systems/acecore-net/pull/376) tras confirmar la coincidencia.

Simule versiones iguales, una publicada más reciente y una ilegible. Si un fallo de lectura cuenta como coincidencia, pasarán inadvertidas actualizaciones pendientes.

## Establecer límites de coste y privacidad en la API pública de búsqueda

La API de búsqueda es un endpoint público que envía el texto introducido por el usuario a un embedding provider. Además de la calidad de búsqueda, su diseño debe contemplar abuso, facturación, logs y URL devueltas.

Por ejemplo, una API pública de búsqueda puede tener estos límites.

| Área             | Ejemplo de implementación                                              |
| ---------------- | ---------------------------------------------------------------------- |
| method／formato  | Aceptar solo JSON POST same-origin                                     |
| body             | Hasta 2KiB; detener la lectura del stream incluso sin `Content-Length` |
| query            | De 2 a 160 caracteres después de normalizar con NFKC                   |
| locale           | Solo `ja`                                                              |
| rate limit       | Separar límites por client y globales según uso y coste esperados      |
| Detención        | Desactivar solo la búsqueda relacionada mediante `SEARCH_ENABLED`      |
| query            | No guardar la raw query en logs, corpus ni Vectorize metadata          |
| URL de resultado | Permitir solo URL publicadas, same-origin y root-relative              |
| Errores          | Devolver un code estructurado por etapa sin escribir el cuerpo en logs |

Un UUID del client no es un límite de facturación sólido porque el usuario puede cambiarlo. Se debe combinar una client key derivada de la información de conexión de Cloudflare, un global limit y la supervisión de uso. Según la escala y el modelo de amenazas, también pueden considerarse Turnstile, WAF o Durable Objects.

Esta arquitectura usa D1 para el rate limit, pero D1 no es un requisito para adoptar Vectorize. Lo mismo se aplica a R2. Hay que elegirlos según el origen del texto y el lugar donde deba mantenerse el estado del rate limit.

## Dar contratos distintos a la búsqueda relacionada y al chat de AI generativa

La búsqueda relacionada convierte un término enviado explícitamente en un embedding y busca páginas públicas cercanas. El chat de AI generativa es otra función que construye una respuesta a partir de una pregunta y, a menudo, del historial de conversación.

No hay que agrupar ambas como una vaga «búsqueda de AI». Los datos enviados, el alcance de las fuentes, el comportamiento ante fallos, el uso y las explicaciones de privacidad deben diseñarse por separado; nunca se debe enviar silenciosamente un fallback de búsqueda relacionada al chat de AI generativa.

## No mezclar las responsabilidades de los destinos de búsqueda

Las fuentes con distinta frecuencia de actualización y requisitos de exactitud —como páginas corporativas, procedimientos de soporte, políticas y conocimiento interno— deben usar destinos de búsqueda diferentes.

- Buscar las explicaciones del sitio público solo en su corpus público.
- Buscar políticas y procedimientos cambiantes en su fuente oficial primaria.
- No hacer fallback de la búsqueda relacionada a una fuente sin relación.
- Enlazar solo las páginas seleccionadas como fundamento.
- No inferir información que no se pueda verificar en su fuente.

Esto también es importante en RAG y chats de orientación. Cuantas más fuentes se puedan consultar, más necesario es decidir de antemano qué preguntas van a cada fuente y qué no debe responderse cuando no hay información.

## Fallos reales y cambios para la siguiente vez

Estos son problemas que tienden a repetirse y conviene considerar desde el principio.

| Síntoma                                                      | Causa                                                                   | Siguiente acción                                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Se añadió un binding, pero no existe una función de búsqueda | No se diseñaron la API, el corpus, el reindexado, los permisos ni la UI | Definir el contrato de búsqueda y el flujo operativo antes de crear el index                |
| Se adivinan las dimensions al crear el index                 | Se mira solo el nombre del model sin comprobar la salida real           | Revisar el embedding length real antes de crearlo                                           |
| Los vectors existentes no aparecen con metadata filter       | Se insertaron antes de crear el metadata index                          | Crear primero el metadata index y volver a hacer upsert de los vectors existentes           |
| La query es inestable justo después de sincronizar           | La mutation es asíncrona                                                | Esperar la convergencia con `mutationId` e index info                                       |
| Se producen muchos embeddings nuevos y delete                | El vector ID cambia en cada ejecución                                   | Usar ID deterministas derivados del content hash                                            |
| Un schedule permanece en waiting                             | Production Environment exige aprobación                                 | Diseñar conjuntamente la sincronización periódica y la política de aprobación               |
| Tests o Git fallan en Windows                                | Factores del entorno como `spawn EPERM`, locks o caches                 | Comparar con el baseline, fijar Node version y aislar con un `npm ci` limpio                |
| Se considera que un API timeout es un fallo de código        | Fallo temporal, payload incorrecto o latencia del provider              | Repetir con el contract correcto y distinguir un resultado puntual de un fallo reproducible |

También es importante no atribuir erróneamente a Vectorize un problema de dependencias o del entorno de ejecución. Hay que comprobar si el mismo error aparece en el baseline anterior al cambio y separar los defectos del código de los fallos del entorno.

## Registrar «implementado» en cuatro etapas

Distinguir estos estados en artículos e informes reduce las confusiones.

| Estado                | Ejemplo de condición de finalización                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Implementado          | La API, el corpus, el script de sincronización y la UI existen en una branch                                            |
| Validado localmente   | El build, la comprobación de tipos, los contract tests y el dry-run terminan correctamente                              |
| Verificado en Preview | Se comprobaron el fallback de Pagefind tras enviar la consulta y la UI                                                  |
| Activo en Production  | Se sincronizó el commit publicado y se verificaron la convergencia de mutations, la API y el procedimiento de detención |

Usa estas etapas también en las notas de publicación y los informes de finalización. Así se evita confundir una branch que solo contiene código con una función de búsqueda publicada de forma segura.

Además del número de tests correctos, indicar qué sigue sin verificarse es la información operativa más útil para la siguiente persona responsable.

## Arquitectura mínima para extenderlo a otro sitio

Para otro sitio Astro y Cloudflare Pages, la arquitectura mínima es la siguiente.

```txt
Astro build
  -> HTML publicado
  -> Pagefind index
  -> Vectorize corpus (refleja locale / canonical / noindex)

Cloudflare Pages Function
  -> input validation
  -> Cloudflare Workers AI (@cf/baai/bge-m3)
  -> Vectorize query
  -> devolver solo URL publicadas

GitHub Actions
  -> resolver el commit publicado
  -> regenerar el corpus
  -> sincronizar solo el index de Production incluido en la allowlist
  -> delete después de que converja el upsert
  -> registrar la corpus version

Pages Preview
  -> SEARCH_ENABLED=false
  -> comprobar el fallback de Pagefind tras enviar la consulta
```

No es necesario añadir generación de respuestas con un LLM desde el principio. Primero conviene construir una búsqueda que devuelva páginas relacionadas de forma segura y que pueda evaluarse. Si más adelante se añade generación de respuestas, el texto recuperado, las URL que se pueden citar y las condiciones en las que no se debe responder deben definirse como otro contrato.

## Respuestas de búsqueda — Prueba local

Guarda el código como `check.mjs` en una carpeta vacía y ejecuta `node check.mjs`. Basta con Node.js 24.24.0.

```js
function next(result) {
  if (!Array.isArray(result?.matches)) return "error";
  if (!result.matches.length) return "empty";
  return result.matches.every((m) => typeof m?.id === "string" && m.id.trim())
    ? "lookup"
    : "error";
}
for (const r of [
  { matches: [{ id: "a" }] },
  { matches: [] },
  {},
  { matches: [{}] },
])
  console.log(next(r));
```

**Salida comprobada (2026-12-21)**

```text
lookup
empty
error
error
```

Con lookup recupera el texto publicado, con empty revisa la pregunta y con error la consulta al servicio. Conserva el índice anterior si se interrumpe la paginación.

## Resumen

La parte difícil de adoptar Cloudflare Vectorize no es la nearest-neighbor query.

Lo que determina la calidad al extenderlo a otro sitio es el diseño operativo: qué se indexa como información pública, cómo se identifican chunks sin cambios, cómo se detiene una sincronización incorrecta, cómo se alinea el corpus con el commit publicado y cómo se conserva la búsqueda normal durante un fallo.

Las conclusiones son sencillas.

- Mantener Pagefind como fallback de la búsqueda relacionada
- Usar Vectorize para la búsqueda relacionada al enviar la consulta
- Generar el corpus desde el HTML publicado
- Derivar ID y version del content hash de forma determinista
- Desactivar la búsqueda semántica de este sitio en Preview y limitar Vectorize, D1 y los permisos de sincronización a Production
- Mantener la búsqueda fail-soft y la sincronización y publicación fail-closed
- Registrar implementación, validación local, verificación de UI en Preview y Production como estados diferentes

Establecer primero estos límites facilita operar Vectorize como una base de búsqueda que se actualiza continuamente, y no como una función aislada de AI.

## Actualización del 6 de octubre de 2026: distinguir cero resultados de una respuesta no válida

Que no haya coincidencias en una búsqueda no es lo mismo que un fallo de recuperación, una respuesta HTTP distinta de 2xx o un formato de respuesta no válido. En una mejora anonimizada del proceso de respuestas, los errores de recuperación y las respuestas no válidas ya no se tratan como una búsqueda confirmada para después generar una respuesta pública. La ruta de reserva de la interfaz de búsqueda a Pagefind estático también se mantiene separada de la decisión de enviar externamente una respuesta basada en fuentes.

Incluso una búsqueda normal con cero resultados no garantiza que exista una respuesta respaldada por evidencia. La generación de contenido, la comprobación antes del envío y la aprobación operativa son límites distintos. La relación entre el estado de una conversación y las promesas que se pueden cumplir se explica en [Protecciones para respuestas de IA](/insights/ai-reply-capability-guardrails/).

Esta condición de parada ante fallos de recuperación se confirmó en el código corregido y la revisión de PR. Los registros no permiten confirmar el despliegue en producción de esa ruta ni su aplicación a respuestas reales; no se presenta como una función en servicio.
