---
title: Separar o número principal, o número direto e o FAX com OCR de cartões de visita no iPhone. Transformar os resultados de reconhecimento do Vision em candidatos de entrada.
description: Como classificar as linhas de um cartão de visita lidas com o Vision em número direto, número principal e FAX. Definimos as condições de correção manual com base em exemplos de linhas com dígitos de largura total ou com vários títulos.
date: "2027-01-02T11:30:00+09:00"
author: gui
image: /images/insights/covers/profile-import-draft-boundaries-cover-v1.webp
tags:
  - iOS
  - Vision
  - OCR
processFigure:
  eyebrow: Diagrama do processo
  title: Do cartão de visita aos candidatos ao registo
  steps:
    - title: Câmara
      description: Enquadrar o cartão de visita
      icon: i-lucide-inbox
    - title: Vision
      description: Obter as linhas reconhecidas e as suas posições
      icon: i-lucide-settings
    - title: Ecrã de registo
      description: Separar candidatos e itens para confirmação
      icon: i-lucide-check
---

Depois de ler um cartão de visita, todos os números estavam corretos, mas o número de FAX foi colocado no campo de telefone. Separar o processamento que lê os caracteres do processamento que decide a que campo de entrada cada um corresponde permite melhorar este último sem voltar a fotografar o mesmo cartão.

Quem cria o ecrã de importação de cartões de visita associa, pelas coordenadas, os rótulos e os números reconhecidos separadamente pelo Vision.

Data de confirmação: 21/12/2026

## Primeiro, testar a classificação apenas com linhas reconhecidas fictícias

Consideramos um cartão de visita horizontal, com o rótulo e o número na mesma linha. Uniformizamos os dígitos de largura total e utilizamos apenas linhas com um único rótulo e um único número. Os números seguintes servem apenas como exemplo.

Com o Python 3.13, guarde o código seguinte em `example.py` e execute `python example.py`.

```python
import re, unicodedata
rows = ["代表 ００-００００-０００１","直通 00-0000-0002",
        "FAX 00-0000-0003","TEL / FAX 00-0000-0004"]
by_label, review = {}, []
for raw in rows:
    line = unicodedata.normalize("NFKC", raw).upper()
    labels = re.findall("直通|代表|FAX|TEL", line)
    numbers = re.findall(r"(?<!\d)0\d{1,3}-\d{1,4}-\d{4}(?!\d)", line)
    if len(labels) == len(numbers) == 1:
        by_label.setdefault(labels[0], []).append(numbers[0])
    else:
        review.append(line)
assert len(review) == 1 and by_label["直通"] == ["00-0000-0002"]
print(by_label)
print("review", review)
```

Resultado da execução

```text
{'代表': ['00-0000-0001'], '直通': ['00-0000-0002'], 'FAX': ['00-0000-0003']}
review ['TEL / FAX 00-0000-0004']
```

O número principal, o número direto e o FAX tornam-se candidatos separados, e apenas as linhas com função combinada ficam a aguardar confirmação. Mesmo quando há vários rótulos iguais, mantemos o array e não o sobrescrevemos apenas com o último valor. Esta expressão regular limita-se aos exemplos com hífen.

Para confirmar as especificações, utilize [Reconhecimento de texto em imagens com o Apple Vision](https://developer.apple.com/documentation/vision/recognizing-text-in-images).

## Como passar os resultados do Vision

Abaixo está um exemplo de leitura das linhas reconhecidas a partir de um CGImage com a orientação corrigida. O reconhecimento é executado num local que não interfere com a renderização do ecrã. Num layout de 2 colunas, em vez de usar apenas as cadeias de caracteres, mantemos o boundingBox de cada linha e priorizamos os candidatos do mesmo bloco e da mesma coluna.

Durante o desenvolvimento, revimos nomes com cargos, vários números e o cancelamento da captura, e distribuímos uma build interna. Aqui, o resultado da execução diz respeito apenas à classificação das cadeias de caracteres. Nos testes em papel, variamos a inclinação e a iluminação e contamos separadamente a exatidão do próprio número e a exatidão do destino atribuído.

O texto seguinte é um excerto para integração. Não está incluído no resultado da execução acima.

```swift
import Vision
import CoreGraphics

func lines(_ image: CGImage) throws -> [(String, CGRect)] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ja-JP", "en-US"]
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return (request.results ?? []).compactMap { row in
        guard let best = row.topCandidates(1).first else { return nil }
        return (best.string, row.boundingBox)
    }
}
```

Consulte também [VNRecognizeTextRequest da Apple](https://developer.apple.com/documentation/vision/vnrecognizetextrequest).

## Quando um número direto está logo abaixo do FAX, como medir a proximidade?

No callback de conclusão do VNDocumentCameraViewController, extraímos scan.imageOfPage(at:), corrigimos a rotação e passamos o resultado para as lines anteriores. Mantemos minX, midY e height de cada retângulo. Segue-se um cartão de visita de uma só coluna, com o rótulo à esquerda e o número à direita.

Pode confirmar as especificações das funcionalidades utilizadas em [Digitalização de documentos com o VisionKit](https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller).

Numa pasta de trabalho vazia, guarde o código seguinte em `lab.py` e, com o Python 3.13, execute `python lab.py`.

```python
labels=[("FAX",.1,.81,.04),("直通",.1,.75,.04)]
numbers=[("0001",.3,.80,.04),("0002",.3,.75,.04),("0003",.3,.78,.08)]
def match(number):
    digits,x,y,h=number
    hits=[name for name,lx,ly,lh in labels
          if 0<x-lx<.45 and abs(y-ly)<=max(h,lh)*.55]
    return hits[0] if len(hits)==1 else "確認"
result=[(n[0],match(n)) for n in numbers]
assert [v for _,v in result]==["FAX","直通","確認"]
print(result)
```

Resultado da verificação

```text
[('0001', 'FAX'), ('0002', '直通'), ('0003', '確認')]
```

0.55 vezes a altura é a margem de tolerância utilizada no teste. Como o elemento n.º 3 abrange as duas linhas, suspendemos o preenchimento automático. Em layouts com várias colunas, limitamos primeiro os candidatos pelo intervalo de cada coluna e, se restarem vários números para o mesmo rótulo, enviamos todos em conjunto para confirmação. Ao sobrepor a página para visualização, convertemos o retângulo com origem no canto inferior esquerdo para a distância a partir do topo, 1 − maxY, e adicionamos as margens da imagem.

Artigo relacionado: [Verificação do rascunho antes do registo](/insights/profile-import-draft-boundaries/)
