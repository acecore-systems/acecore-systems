---
title: O que comparar na sincronização diferencial de CSV? Separar a data e a hora de obtenção dos dados de negócio
description: Como enviar apenas novas linhas e correções a partir de um CSV atualizado diariamente. Explicamos casos como mudanças na data e hora de obtenção, linhas ausentes e a reexecução com os mesmos dados.
date: "2026-12-29T11:30:00+09:00"
author: gui
image: /images/insights/covers/private-dashboard-access-and-aggregation-cover-v1.webp
tags:
  - Python
  - CSV
  - Sincronização de dados
processFigure:
  eyebrow: Diagrama do processo
  title: Relação entre o arquivo original e o registro de envio
  steps:
    - title: Fonte
      description: Armazenar o original e a data e hora de obtenção
      icon: i-lucide-inbox
    - title: Detecção de diferenças
      description: Comparar itens de negócio por um ID fixo
      icon: i-lucide-settings
    - title: Destino
      description: Atualizar o registro de envio após a confirmação de aplicação
      icon: i-lucide-check
---

O arquivo é atualizado todos os dias, mas, na prática, só a data e a hora de obtenção mudaram. Se decidirmos o envio com base no hash do arquivo original, todas as linhas serão marcadas para atualização a cada manhã.

Para quem sincroniza CSVs com sistemas externos, criamos um mecanismo que não deixa passar nenhuma atualização e permite reenviar a mesma alteração.

Verificado em: 2026-12-21

## Quando a linha é a mesma e quando os valores são os mesmos

Usamos como chave de correspondência o ID da instalação, que não muda nos dados de origem. Os nomes entram na comparação porque são corrigidos. A ordem das colunas da tabela e a data e hora de obtenção ficam fora da decisão de envio, mas continuam no arquivo original para fins de investigação.

Com o Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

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

Resultado da execução

```text
send ['02', '03'] review ['04']
repeat []
```

01 mudou apenas no horário, 02 é uma correção e 03 é um novo registro. 04, que não aparece mais entre os resultados, permanece aguardando verificação. Mesmo nos dias em que a obtenção para no meio de uma página, as instalações restantes não são excluídas.

Para confirmar a especificação, usamos [o UPSERT do SQLite](https://www.sqlite.org/lang_upsert.html).

## Quando a confirmação de recebimento não retorna

Se houver uma interrupção entre o envio e a atualização do registro de envio, a mesma diferença surgirá na próxima vez. No destino, registramos juntos o ID original e a versão da alteração, em uma estrutura que impede que o reenvio da mesma versão aumente o histórico. Nos dias em que as regras de normalização de nomes forem alteradas, não enviamos nada: primeiro comparamos as contagens.

Também testamos, em uma ferramenta real de coleta, ignorar apenas as mudanças na data e hora de obtenção e no hash do arquivo original, além de alterações que evitam gravações simultâneas entre execução sob demanda e processamento periódico. Este exemplo verifica a determinação de diferenças. A continuidade da operação autônoma e o sucesso na coleta em sites externos são medidos separadamente.

Consulte também [as transações do SQLite](https://www.sqlite.org/lang_transaction.html).

## Armazenar diferenças e pendências de envio juntas

Este é um exemplo de um único processo de ingestão que entrega os dados em sequência ao lado receptor. Como até alterações que retornam ao estado original ficam registradas no histórico, julgar duplicatas apenas pelo hash do conteúdo é problemático. Dividimos A→B→A em três versões.

Na [leitura de CSV no Python](https://docs.python.org/ja/3/library/csv.html), é possível verificar a especificação dos recursos utilizados.

Em uma pasta de trabalho vazia, salve o código a seguir em `lab.py` e, com o Python 3.13, execute `python lab.py`.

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

Resultado da verificação

```text
[(1, 'A'), (2, 'B'), (3, 'A')]
```

Criamos uma situação em que a comunicação foi interrompida logo após a aceitação do item 1. Mesmo após o reenvio, o histórico permanece com 3 linhas. Se o lado receptor também atualizar o valor atual, ele só sobrescreverá na mesma transação da adição ao histórico quando a versão recebida for maior que a versão atual. O ID original é lido como string, preservando o 0 inicial. Linhas ausentes só são interpretadas como exclusões quando é possível verificar a obtenção completa.

Artigo relacionado: [Reimportação de dados públicos](/insights/public-register-snapshot-review/)
