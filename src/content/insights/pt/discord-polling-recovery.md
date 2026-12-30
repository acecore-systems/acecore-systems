---
title: Se o polling do bot do Discord parar, a partir de qual mensagem retomar a leitura?
description: Para não perder nenhuma mensagem se o polling parar, atualize juntos o salvamento das mensagens e a posição de obtenção, e separe os casos em que o resultado de uma resposta é desconhecido.
date: "2026-12-30T11:30:00+09:00"
author: gui
image: /images/insights/covers/ai-chat-markdown-link-safety-cover-v2.webp
tags:
  - Discord
  - Bot
  - SQLite
processFigure:
  eyebrow: Diagrama de estrutura
  title: Gerenciamento da posição de polling e das respostas
  steps:
    - title: Processo de polling
      description: Obter do mais antigo para o mais novo
      icon: i-lucide-inbox
    - title: Caixa de entrada e progresso
      description: Salvar na mesma transação
      icon: i-lucide-settings
    - title: Processamento de respostas
      description: Conferir quando a entrega for desconhecida
      icon: i-lucide-check
---

O bot recuperou 3 mensagens de uma só vez e parou na 2ª. Se a retomada começar do ID da 3ª mensagem vista por último, nem a 2ª nem a 3ª mensagem serão processadas. É preciso definir até onde algo é considerado lido.

Um desenvolvedor de um bot que salva o histórico do Discord cria um processo de polling que não pula nenhuma mensagem, mesmo quando várias páginas de postagens aumentam durante uma interrupção.

Data de verificação: 2026-12-21

## Antes de responder, crie um ponto de retomada

Só avance o progresso depois de salvar localmente o conteúdo já obtido. Outro processo é responsável pelo envio das respostas. Aqui, limitamos tudo a um único canal e usamos números sequenciais como IDs de mensagem fictícios.

Com o Python 3.13, salve o código a seguir em `example.py` e execute `python example.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(id INTEGER PRIMARY KEY, body TEXT, state TEXT);
CREATE TABLE cursor(last INTEGER);
INSERT INTO cursor VALUES(0);
""")
def poll(fail):
    last, = db.execute("SELECT last FROM cursor").fetchone()
    for i in range(last+1, 4):
        with db:
            db.execute("INSERT INTO inbox VALUES(?,?,'new')",(i,str(i)))
            if i == fail:
                raise InterruptedError
            db.execute("UPDATE cursor SET last=?", (i,))
try:
    poll(2)
except InterruptedError:
    print("resume after", db.execute("SELECT last FROM cursor").fetchone()[0])
poll(None)
db.execute("UPDATE inbox SET state='unknown' WHERE id=2")
poll(None)
queued = db.execute("SELECT id FROM inbox WHERE state='new' ORDER BY id").fetchall()
assert queued == [(1,), (3,)]
print("send", queued)
```

Resultado da execução

```text
resume after 1
send [(1,), (3,)]
```

Se o salvamento parar durante a 2ª mensagem, tanto a inserção na caixa de entrada quanto o progresso serão revertidos. Depois de reler e remover da resposta automática a 2ª mensagem, cujo resultado de envio é desconhecido, restarão a 1 e a 3. Em uma conversa em que a ordem é importante, retenha também a 3ª.

Para verificar as especificações, consulte [Limites de requisições da API do Discord](https://docs.discord.com/developers/topics/rate-limits).

## Ajuste a nova tentativa conforme a obtenção e o envio

No bot em operação, requisições GET repetidas para buscar respostas anteriores se sobrepuseram e, com o código 429, o polling ficou parado por cerca de 10 minutos. Reduzimos o número de consultas e alteramos os GETs para aguardar o tempo especificado antes de tentar novamente. Se a conexão cair após o envio de uma resposta, ela já pode ter sido publicada. Deixe um marcador de processamento antes de enviar e, ao reiniciar, compare esse marcador com o histórico de envios.

Os IDs reais não são sequenciais. Mantenha uma posição de obtenção por canal, não pule páginas intermediárias e salve os IDs obtidos exatamente como foram recebidos.

Consulte também [Transações do SQLite](https://www.sqlite.org/lang_transaction.html).

## Retorne da página mais recente ao passado e finalize somente ao alcançar o limite anterior

Chame GET /channels/{channel.id}/messages inicialmente sem before e, nas chamadas seguintes, especifique o menor ID da página como before. No teste, reduzimos 1 página para 2 mensagens. Mantenha os IDs como strings durante a comunicação e converta para inteiros do Python somente na comparação.

Você pode verificar as especificações dos recursos usados em [Comunicação HTTP com urllib.request](https://docs.python.org/ja/3/library/urllib.request.html).

Em uma pasta de trabalho vazia, salve o código a seguir em `lab.py` e, com o Python 3.13, execute `python lab.py`.

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE inbox(ch TEXT,id TEXT,PRIMARY KEY(ch,id));
CREATE TABLE cursor(ch TEXT PRIMARY KEY,last TEXT);
INSERT INTO cursor VALUES('a','10');
""")
def page(before):
    return [str(n) for n in (91,73,41,25,10,2) if before is None or n<before][:2]
def poll(ch,fail=False):
    last = int(db.execute("SELECT last FROM cursor WHERE ch=?",(ch,)).fetchone()[0])
    before = None
    high = last
    while ids := page(before):
        low = min(map(int,ids))
        if before is not None and low >= before: raise ValueError("cursor")
        high = max(high,*map(int,ids))
        with db:
            db.executemany("INSERT OR IGNORE INTO inbox VALUES(?,?)",
                           [(ch,i) for i in ids if int(i)>last])
        if fail: return
        if low <= last: break
        before = low
    with db:
        db.execute("UPDATE cursor SET last=? WHERE ch=?",(str(high),ch))
poll("a",True)
assert db.execute("SELECT last FROM cursor").fetchone()[0]=="10"
poll("a")
ids = sorted(int(i) for i, in db.execute("SELECT id FROM inbox"))
assert ids == [25,41,73,91]
print(ids)
```

Resultado da verificação

```text
[25, 41, 73, 91]
```

Mesmo que pare na página 1, a posição anterior permanece em 10. Se salvar 91 primeiro, você pulará 25 e 41. Na prática, limite o polling a uma única execução por canal e não converta um erro 429 intermediário ou um erro de permissão em um array vazio. As respostas são processadas em ordem do mais antigo para o mais novo dentro do intervalo confirmado, após o sucesso do polling. Não é possível restaurar publicações excluídas com esse método.

Artigo relacionado: [Determinação do texto da resposta](/insights/ai-reply-capability-guardrails/)
