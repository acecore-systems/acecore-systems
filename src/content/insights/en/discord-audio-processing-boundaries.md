---
title: "Processing Discord Meeting Audio: Recording, Transcription, and Shutdown Checks"
description: "How to design audio reception and transcription separately from consent, retention, and completion checks at shutdown."
date: "2026-11-17T12:00:00+09:00"
lastUpdated: "2026-12-21T09:45:00+09:00"
author: gui
image: /images/insights/covers/nextcloud-talk-operations-notifications-cover-v1.webp
tags: ["Discord", "Audio", "Operations"]
processFigure:
  title: "Meeting decisions"
  steps:
    - title: "Input"
      description: "lines"
      icon: i-lucide-inbox
    - title: "Check"
      description: "Meeting decisions"
      icon: i-lucide-settings
    - title: "Result"
      description: "review / ok"
      icon: i-lucide-check
articleKind: implementation
---

A system that creates meeting minutes from audio needs more than the ability to receive it. It also needs a plan for informing participants, where audio is sent, and what processing remains at shutdown. This article describes the processing boundaries we tested without including actual conversations or audio.

<figure class="article-diagram" data-layout="flow" data-tone="blue" data-count="3" aria-labelledby="diagram-discord-audio-processing-boundaries">
  <figcaption><strong id="diagram-discord-audio-processing-boundaries">Processing Discord Meeting Audio: Recording, Transcription, and Shutdown Checks</strong><span>How to design audio reception and transcription separately from consent, retention, and completion checks at shutdown.</span></figcaption>
  <ol class="article-diagram__nodes">
    <li><strong>Before joining</strong><span>Explain recording, destinations, and retention.</span></li>
    <li><strong>Receive and segment</strong><span>Split audio into segments and track the number being processed.</span></li>
    <li><strong>Stop</strong><span>Close intake and wait for segments being processed.</span></li>
  </ol>
</figure>

## Design recording and transcription separately

Before starting, tell participants whether the meeting will be recorded, where audio will be sent, how long it will be retained, and how it will be used. Decide how to accommodate people who do not want to participate or be recorded. Clear notifications are also needed for people who join late or when recording resumes. Since audio and transcripts may contain personal information, establish access permissions, deletion procedures, and what information to include in logs in advance.

Technically, connection, audio reception, segmentation, transcription, and minute-taking are separate stages. Check the connection requirements in the [Discord voice connection documentation](https://docs.discord.com/developers/topics/voice-connections), and review the conditions of the library and provider you actually use.

## Release completed tasks and wait at shutdown

Our internal Rust meeting bot splits audio approximately every 15 seconds or at silence and limits the number of concurrent transcription tasks. Keeping completed tasks until shutdown caused them to be included in the displayed count of pending work, so we changed the bot to track only running tasks. At shutdown, it takes in audio already received, closes intake for new audio, and then waits for segments being processed.

In regression testing, we confirmed that the tracked count cleared after 16 segments were processed consecutively, and that shutdown saved the last segment being processed before exiting. This was a control test; it does not demonstrate memory usage over a long production meeting or audio quality for all participants.

## Compare the ends of the transcript and minutes

In a meeting of about 81 minutes reviewed in December 2026, the recording reached the last 8 seconds, but decision extraction stopped at item 774 of 1,490. Connection duration and the last save time alone would miss the gap.

The input exceeded the processor’s length limit. We shortened repetitive details and linked decisions to their source remarks. At rollout, coverage of the final decision in another long meeting remained unverified.

Test a fictional discussion that proposes Wednesday at first and switches to Friday near the end. Check that the minutes say Friday and cite the later remark.

## Start testing with synthetic audio

Use short, fictional audio samples to test silence, continuous speech, a full set of processing slots, and segments received just before shutdown. Check how far each stage—reception, conversion, transmission, and storage—has progressed, and decide how to retry or delete data after a failure. Introduce the system to real meetings only after explaining it to participants, obtaining consent, and confirming permissions and retention periods. Verified on: 2026-11-17.

## Meeting decisions — Local test

In an empty folder, save the code as `check.mjs` and run `node check.mjs`. Only built-in Node.js 24.24.0 features are needed.

```js
const lines = [
  [1, "水曜"],
  [8, "保留"],
  [12, "金曜"],
];
const [id, day] = lines.at(-1);
for (const [ref, value] of [
  [1, "水曜"],
  [1, "金曜"],
  [12, "金曜"],
]) {
  console.log(ref, value, ref === id && value === day ? "ok" : "review");
}
```

**Observed output (2026-12-21)**

```text
1 水曜 review
1 金曜 review
12 金曜 ok
```

Reject the correct weekday if the evidence cites the opening suggestion. For real meetings have a reviewer identify the final decision.
