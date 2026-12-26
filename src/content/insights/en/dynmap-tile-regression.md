---
title: "Automate Paper and Dynmap rendering tests: when the terrain is restored, does the map revert too?"
description: In a Minecraft test world, compare the state before and after a block change and its removal. See how to avoid mistakenly passing a map whose rendering has stalled.
date: "2026-12-26T11:30:00+09:00"
author: gui
image: /images/insights/covers/minecraft-latency-investigation-cover-v1.webp
tags:
  - Minecraft
  - Paper
  - Dynmap
processFigure:
  eyebrow: Process diagram
  title: Rendering and restoration check
  steps:
    - title: Test world
      description: Save the initial render
      icon: i-lucide-inbox
    - title: Change the terrain
      description: Wait for the target tile to change
      icon: i-lucide-settings
    - title: Restore the terrain
      description: Re-check whether the difference has disappeared
      icon: i-lucide-check
---

Even if you open the map image, if it still shows the old picture after a block change, updates have stalled. If you compare only the initial state and the restored state, even a map that was never updated will pass.

For anyone who wants to automatically check whether terrain changes in Paper are reflected in Dynmap, we create a test that distinguishes tile recompression from actual rendering changes.

Last checked: 2026-12-21

## Require the map to change in between as well

In a test world with the same rendering conditions, save the normal tiles before the change, after the change, and after removal to separate folders. Below is an example that tries only the comparison logic. It uses small byte strings instead of images, so you can try it without a server.

With Python 3.13, save the following code to `example.py` and run `python example.py`.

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

Execution result

```text
['0.png', '1.png'] []
```

Only the 2 tiles targeted for change change, and the post-restoration difference is empty. In an actual isolated test as well, on Paper 1.21.4 and 26.2, we changed 64 blocks and confirmed the change in 2 normal tiles and the match after removal. The number of tiles varies depending on terrain position and rendering range.

Use [Paper task execution and threads](https://docs.papermc.io/paper/dev/scheduler/) to check the specifications.

## What to wait for in a real world

In a flat area for testing, fix the coordinates and viewpoint and complete a full render first. Next, place a conspicuous block of 8×8 at the same height and wait for the target image to update. To avoid judging the result stable before the target changes, check in order: change detection, resolution of pending renders, and consistency across consecutive reloads. A timeout is a failure.

Perform block operations on the appropriate server-side execution thread, and hand image comparison off to a separate process. If the PNG compression method changes, the file will differ even when the image is the same. If a difference appears, compare the decoded pixels as well.

See also [Dynmap source and configuration](https://github.com/webbukkit/dynmap).

## Decode the PNG back to pixels and wait for it to keep matching for 2 consecutive times

Prepare with python -m pip install Pillow. The target is 1 tile at a fixed daytime map and zoom level. Assuming the pending render count and tile can be obtained at the same timing, first try the judgment using an in-memory PNG.

Check the specifications of the features used in [Dynmap operation commands](https://github.com/webbukkit/dynmap/wiki/Commands) and [image loading in Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html).

In an empty working folder, save the following code to `lab.py`, and with Python 3.13, run `python lab.py`.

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

Verification results

```text
4 3 True
unchanged
```

The change is confirmed at iteration 4, and the restoration at iteration 3. On a real server, in an isolated test world, save the block state and tile at a visible location and place a marker on the server thread. Monitor in a separate process at 1 per second, up to 60 times, and schedule restoration of the original block state in a finally block even on failure. After restoration, wait again using the pixels from the change as the reference. The pending render count cannot be determined from the image alone, so if it cannot be obtained, record it as unverified.

Related article: [Map tile migration](/insights/dynmap-512-migration/)
