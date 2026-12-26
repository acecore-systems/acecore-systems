---
title: Automatizar os testes de renderização do Paper e do Dynmap. Quando o terreno é restaurado, o mapa volta também ao estado original?
description: Compare antes e depois de alterações e remoções de blocos num mundo de teste do Minecraft. Saiba como evitar aprovar erroneamente um mapa cuja renderização parou.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: Diagrama estrutural
  title: Verificação da renderização e da restauração
  steps:
    - title: Mundo de teste
      description: Guardar a renderização inicial
      icon: i-lucide-inbox
    - title: Alterar o terreno
      description: Aguardar a alteração do tile alvo
      icon: i-lucide-settings
    - title: Restaurar o terreno
      description: Verificar novamente se a diferença desapareceu
      icon: i-lucide-check
---

Mesmo ao abrir a imagem do mapa, se ela continuar a mostrar a imagem antiga depois de um bloco ser alterado, a atualização parou. Se apenas compararmos o estado inicial com o estado restaurado, até um mapa que nunca foi atualizado passará no teste.

Quem quer determinar automaticamente se as alterações no terreno feitas no Paper foram refletidas no Dynmap cria um teste que distingue a recompressão de tiles das alterações de renderização.

Data de verificação: 21/12/2026

## Incluir também a alteração intermédia como condição de aprovação

Num mundo de teste com as mesmas condições de renderização, guarde os tiles normais antes da alteração, depois da alteração e após a remoção em pastas separadas. O exemplo abaixo testa apenas o processamento de comparação. Utiliza pequenas sequências de bytes em vez de imagens, por isso pode ser experimentado sem um servidor.

No Python 3.13, guarde o código seguinte em `example.py` e execute `python example.py`.

```python
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory

def snapshot(folder):
    return {p.relative_to(folder).as_posix(): sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*.png")}
def diff(a,b):
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))

with TemporaryDirectory() as temp:
    root = Path(temp)
    files = [root/f"{i}.png" for i in range(3)]
    for p in files:
        p.write_bytes(b"original")
    before = snapshot(root)
    assert before
    for p in files[:2]:
        p.write_bytes(b"changed")
    middle = snapshot(root)
    for p in files[:2]:
        p.write_bytes(b"original")
    after = snapshot(root)
    assert diff(before,middle) == ["0.png","1.png"]
    assert before == after
    print(diff(before,middle), diff(before,after))
```

Resultado da execução

```text
['0.png', '1.png'] []
```

Apenas 2 tiles objeto da alteração mudam, e a diferença após a restauração é vazia. Também num teste isolado real, alterámos 64 blocos no Paper 1.21.4 e 26.2 e confirmámos a alteração em 2 tiles normais e a correspondência após a remoção. O número de tiles varia consoante a posição do terreno e a área de renderização.

Para confirmar a especificação, utilize [Execução de tarefas e threads no Paper](https://docs.papermc.io/paper/dev/scheduler/).

## O que aguardar num mundo real

Fixe as coordenadas e o ponto de vista num terreno plano de teste e conclua primeiro a renderização completa. Em seguida, coloque um bloco visível de 8×8 na mesma altura e aguarde a atualização da imagem alvo. Para não dar como estável antes de o alvo mudar, verifique, por esta ordem, a deteção da alteração, a resolução da espera de renderização e a correspondência em recarregamentos consecutivos. Um tempo limite corresponde a uma falha.

Realize as operações de blocos na thread de execução adequada do lado do servidor e transfira a comparação de imagens para um processo separado. Se o método de compressão do PNG mudar, o ficheiro será diferente mesmo com a mesma imagem. Se surgir uma diferença, compare também os pixels depois da descodificação.

Consulte também [Código-fonte e configuração do Dynmap](https://github.com/webbukkit/dynmap).

## Aguardar 2 correspondências consecutivas depois de converter o PNG de volta em pixels

Prepare o ambiente com python -m pip install Pillow. O alvo é 1 tile com mapa diurno e zoom fixos. Assumindo que é possível obter, no mesmo momento, a contagem de renderizações pendentes e os tiles, experimente primeiro a avaliação com PNGs em memória.

Pode confirmar as especificações das funcionalidades utilizadas em [Comandos operacionais do Dynmap](https://github.com/webbukkit/dynmap/wiki/Commands) e [Carregamento de imagens com o Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html).

Numa pasta de trabalho vazia, guarde o código seguinte em `lab.py` e execute `python lab.py` com o Python 3.13.

```python
from io import BytesIO
from PIL import Image
from hashlib import sha256
def tile(color,level):
    b=BytesIO()
    Image.new("RGB",(32,32),color).save(b,"PNG",compress_level=level)
    return b.getvalue()
def pixels(data):
    with Image.open(BytesIO(data)) as image:
        return image.size,sha256(image.convert("RGBA").tobytes()).digest()
def wait(samples,previous):
    last=None
    for n,(jobs,data) in enumerate(samples,1):
        current=pixels(data)
        if jobs or current==previous:
            last=None
            continue
        if current==last: return n,current
        last=current
    raise TimeoutError
a,b,c=tile("green",0),tile("red",6),tile("green",9)
assert a!=c and pixels(a)==pixels(c)
n,changed=wait([(0,a),(1,b),(0,b),(0,b)],pixels(a))
m,restored=wait([(0,b),(0,a),(0,c)],changed)
assert restored==pixels(a)
print(n,m,restored==pixels(a))
try: wait([(0,a)]*4,pixels(a))
except TimeoutError: print("unchanged")
else: raise AssertionError
```

Resultado da verificação

```text
4 3 True
unchanged
```

A alteração confirma-se à 4.ª vez e a restauração à 3.ª vez. Num servidor real, num mundo de teste isolado, guarde o estado dos blocos e os tiles numa posição visível e coloque um marcador na thread do servidor. Monitorize num processo separado 1 vez por segundo, até um máximo de 60 vezes, e agende, a partir do finally, a reposição do estado original dos blocos mesmo em caso de falha. Após a restauração, aguarde novamente com base nos pixels do momento da alteração. Como apenas a imagem não permite saber o número de renderizações pendentes, registe como não confirmado se não for possível obtê-lo.

Artigo relacionado [Migração de tiles de mapa](/insights/dynmap-512-migration/)
