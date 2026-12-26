---
title: "Автоматизация теста отрисовки в Paper и Dynmap: возвращается ли карта в исходное состояние после восстановления рельефа?"
description: В тестовом мире Minecraft сравниваются состояния до и после изменения и удаления блоков. Мы рассказываем, как не допустить ложного успешного прохождения карты, отрисовка которой остановилась.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: Структурная схема
  title: Сверка отрисовки и восстановления
  steps:
    - title: Тестовый мир
      description: Сохранить начальную отрисовку
      icon: i-lucide-inbox
    - title: Изменение рельефа
      description: Дождаться изменения целевого тайла
      icon: i-lucide-settings
    - title: Восстановление рельефа
      description: Повторно проверить, исчезла ли разница
      icon: i-lucide-check
---

Если открыть изображение карты, но после изменения блока оно остаётся прежним, значит обновление остановилось. Если сравнивать только начальное состояние и состояние после восстановления, проверку успешно пройдёт даже карта, которая ни разу не обновлялась.

Мы создаём тест, который различает повторное сжатие тайла и изменение отрисовки, для тех, кто хочет автоматически проверять, отразилось ли изменение рельефа в Paper на Dynmap.

Дата проверки: 2026-12-21

## Сделайте промежуточные изменения условием успешного прохождения

В тестовом мире с одинаковыми условиями отрисовки обычные тайлы до изменения, после изменения и после удаления сохраняются в отдельные папки. Ниже приведён пример, в котором проверяется только логика сравнения. Вместо изображений используются небольшие последовательности байтов, поэтому его можно попробовать без сервера.

В Python 3.13 сохраните следующий код в `example.py` и выполните `python example.py`.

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

Результат выполнения

```text
['0.png', '1.png'] []
```

Изменяются только 2 тайла, затронутые изменением, а различий после восстановления нет. В реальном изолированном тесте на Paper 1.21.4 и 26.2 мы изменили 64 блока и подтвердили изменение обычных тайлов в количестве 2 шт. и совпадение после удаления. Количество тайлов зависит от положения рельефа и области отрисовки.

Для проверки спецификации используйте [Выполнение задач и потоки в Paper](https://docs.papermc.io/paper/dev/scheduler/).

## Что ждать в реальном мире

На ровной тестовой площадке зафиксируйте координаты и точку обзора и сначала завершите полную отрисовку. Затем на той же высоте разместите заметный блок размером 8×8 и дождитесь обновления целевого изображения. Чтобы не признать изображение стабильным до изменения, проверяйте в следующем порядке: обнаружение изменения, завершение ожидания отрисовки и совпадение при последовательных повторных загрузках. Истечение времени означает неудачу.

Выполняйте операции с блоками в подходящем исполнительном потоке на стороне сервера, а сравнение изображений передавайте отдельному процессу. Если изменится способ сжатия PNG, файл будет отличаться даже при том же изображении. При обнаружении различия сравните также пиксели после декодирования.

См. также [Исходный код и конфигурация Dynmap](https://github.com/webbukkit/dynmap).

## Подождите, пока PNG после преобразования в пиксели не совпадёт 2 раза подряд

Подготовьте окружение командой python -m pip install Pillow. Цель — 1 тайл с зафиксированными дневной картой и уровнем масштаба. Исходя из предположения, что количество ожидающих отрисовки элементов и тайл можно получить в один и тот же момент, сначала попробуйте проверку на PNG в памяти.

Спецификацию используемых функций можно проверить в разделах [Команды управления Dynmap](https://github.com/webbukkit/dynmap/wiki/Commands) и [Загрузка изображений в Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html).

В пустой рабочей папке сохраните следующий код в `lab.py` и в Python 3.13 выполните `python lab.py`.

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

Результат проверки

```text
4 3 True
unchanged
```

Изменение подтверждается с 4 попытки, восстановление — с 3 попытки. На реальном сервере в изолированном тестовом мире сохраните состояние блоков и тайлы в видимой области и разместите маркер в серверном потоке. Отдельный процесс отслеживает изменения 1 раз в секунду, не более 60 раз, и заранее планирует через finally возврат к исходному состоянию блоков даже в случае неудачи. После восстановления снова дождитесь совпадения, ориентируясь на пиксели, зафиксированные в момент изменения. По одному только изображению нельзя определить количество ожидающих отрисовки элементов, поэтому, если получить его не удастся, отметьте это как непроверенное.

Связанная статья: [Миграция тайлов карты](/insights/dynmap-512-migration/)
