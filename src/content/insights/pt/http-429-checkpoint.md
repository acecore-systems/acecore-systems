---
title: E se a API retornar 429 no item 36? Como criar um job em lote que pode ser retomado do ponto onde parou
description: Usando um exemplo em que a consulta de frete das 47 regiões para no item 36, verificamos um método para retomar do ponto interrompido apenas quando as condições de entrada são as mesmas, bem como a diferença no número de chamadas.
date: "2026-12-22T11:30:00+09:00"
author: gui
image: /images/insights/covers/public-image-cache-and-api-rate-limits-cover-v1.webp
tags:
  - HTTP
  - Processamento em lote
  - Python
processFigure:
  eyebrow: Diagrama de estrutura
  title: Consulta de frete que pode ser retomada
  steps:
    - title: Lista de consultas
      description: Atribuir uma versão às condições de entrada
      icon: i-lucide-inbox
    - title: Local de armazenamento
      description: Registrar os sucessos e a próxima posição
      icon: i-lucide-settings
    - title: Processamento de retomada
      description: Continuar se as condições forem as mesmas
      icon: i-lucide-check
---

Consultando por ordem, as taxas de envio das 47 prefeituras, atingimos o limite de solicitações no item 36. Se começarmos de novo do início, teremos de consultar outra vez os 35 itens concluídos com sucesso justamente quando a cota está mais restrita.

O responsável pelo job em lote que chama sequencialmente uma API de leitura cria um processamento capaz de retomar do ponto interrompido mesmo em um processo separado, após um 429.

Data de confirmação: 2026/12/21

## Não pule as linhas com falha

Salve o número da próxima tentativa. Se você avançar o número ao iniciar a obtenção, o item 36 com falha será omitido. Aqui, usamos uma função que retorna 429 apenas uma vez, sem chamar a API real.

No Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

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

Resultado da execução

```text
83 48 83
```

Começando do início, são 36 + 47 = 83 chamadas; retomando do ponto interrompido, são 36 + 12 = 48 chamadas. Ao alterar as condições, volta-se a 83 chamadas. No teste sintético de consulta de frete, também foram 83 chamadas e 48 chamadas. Como isso inclui o item 36, restam 12 itens.

Para verificar a especificação, use [a explicação da resposta 429 do MDN](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/429).

## Com uma API real, não reenvie imediatamente

Este loop é um experimento para comparar o número de chamadas. Na implementação, verifique o tempo de espera especificado pelo servidor, salve o horário em que a retomada é possível e encerre o processamento. Defina também um limite e o número de novas tentativas para quando não houver tempo de espera.

Nesta auditoria, no prazo de 5 minutos dentro da mesma auditoria, retomamos apenas 1 vez e reverificamos produtos, textos, condições de fabricação e estoque. Se a execução for dividida em várias etapas, salve os resultados bem-sucedidos e o progresso na mesma transação. No processamento paralelo, em vez de um número sequencial, mantenha um conjunto de IDs de regiões concluídas com sucesso. Operações com efeitos colaterais, como a confirmação de pedidos, não podem ter a execução duplicada evitada apenas com este método de consulta.

Veja também [Novas tentativas e significado dos métodos em HTTP](https://www.rfc-editor.org/rfc/rfc9110.html).

## Salve o prazo de espera e feche a conexão

Considerando um job executado periodicamente, passamos os horários em segundos UTC. Aqui, o Retry-After tratado é apenas o formato em segundos. Em caso de data HTTP, converta-a para uma data, calcule a diferença e, se ela não puder ser interpretada, interrompa as novas tentativas automáticas.

Você pode verificar as especificações dos recursos utilizados em [o formato especificado do Retry-After](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Retry-After) e em [a comunicação HTTP com urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

Em uma pasta de trabalho vazia, salve o código a seguir em `lab.py` e, com o Python 3.13, execute `python lab.py`.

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

Resultado da verificação

```text
['pause', 'wait', 'done']
[1, 2, 2, 3]
```

Em 106 segundos, a API não é chamada; em 107 segundos, o item 2 é tentado novamente.

## É possível retomar após encerrar o processo?

Copie `lab.py` para uma nova pasta vazia e substitua as 3 linhas a partir de `print([tick` no final pelas próximas 2 linhas.

```python
import sys
print(tick(int(sys.argv[1]), "v1"), calls)
```

Na mesma pasta, execute `python lab.py 100`, `python lab.py 106` e `python lab.py 107` em ordem. A cada execução, o Python é encerrado, e apenas `job.db` permanece para o próximo processo.

```text
pause [1, 2]
wait []
done [2, 3]
```

Uma lista vazia indica que não houve nenhuma consulta durante a espera. Se a última linha contiver 1, o resultado bem-sucedido não foi recuperado. Verifique o local de execução e a versão das condições de entrada.

Na conexão real, substitua get por urllib.request.urlopen com tempo limite, inspecione a resposta de sucesso e então salve. Calcule o prazo a partir do momento em que o 429 foi realmente recebido. Mesmo ao alterar a versão das condições de entrada, compartilhe o prazo de espera da mesma API. Se houver vários locais de execução, serialize as execuções.

Artigo relacionado: [Distribuição de imagens e limites de API](/insights/public-image-cache-and-api-rate-limits/)
