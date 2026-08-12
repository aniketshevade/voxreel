/**
 * Voice reference recording.
 *
 * Records in the browser, uploads the blob, and converts it to the mono 24 kHz
 * WAV the TTS expects. Recording quality decides output quality more than any
 * other single factor, so the page coaches rather than just presenting a button.
 */

import { Hono } from "hono";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { layout } from "../views/layout.ts";

const PASSAGE = `The trouble with measuring things is that people notice they are
being measured. A number that nobody acts on describes the world. A number that
everybody chases starts to replace it. So the useful question is never just what
should we measure — it is what will people do once they know we are counting.`;

async function listVoices(root: string): Promise<string[]> {
  try {
    return (await fs.readdir(path.join(root, "voices")))
      .filter((f) => f.endsWith("-reference.wav"))
      .map((f) => f.replace(/-reference\.wav$/, ""));
  } catch {
    return [];
  }
}

export function voiceRoutes(app: Hono, ROOT: string) {
  app.get("/voice", async (c) => {
    const voices = await listVoices(ROOT);

    return c.html(
      layout(
        "Voice",
        `<h1>Your voice</h1>
<p class="lede">Twenty to forty seconds of calm speech is enough to clone from.
   The room matters more than the microphone — soft furnishings, no fan, no echo.</p>

<div class="voice-grid">
  <section class="card">
    <h2>Record</h2>
    <p class="muted">Read this aloud at the pace you would narrate. Do not perform it.</p>
    <blockquote id="passage">${PASSAGE}</blockquote>

    <div class="rec-controls">
      <button id="rec-btn" class="btn primary">● Record</button>
      <span id="rec-time" class="rec-time">0.0s</span>
      <span id="rec-hint" class="muted"></span>
    </div>

    <div id="meter-wrap"><div id="meter"></div></div>
    <audio id="playback" controls hidden></audio>

    <form id="save-form" hidden>
      <label>Save as
        <input name="name" value="my-voice" pattern="[a-z0-9-]+" required />
      </label>
      <button class="btn" id="save-btn">Save reference</button>
    </form>
    <p id="save-status" class="muted"></p>
  </section>

  <section class="card">
    <h2>Saved voices</h2>
    ${
      voices.length
        ? `<ul class="voice-list">${voices
            .map(
              (v) => `<li>
                <span>${v}</span>
                <audio controls src="/voice/audio/${v}"></audio>
              </li>`,
            )
            .join("")}</ul>`
        : `<p class="muted">Nothing recorded yet.</p>`
    }
    <h3>Or upload a file</h3>
    <form hx-post="/voice/upload" hx-encoding="multipart/form-data" hx-target="#save-status">
      <input type="file" name="audio" accept="audio/*" required />
      <input name="name" value="my-voice" pattern="[a-z0-9-]+" required />
      <button class="btn">Upload</button>
    </form>
  </section>
</div>

<script>
// MediaRecorder gives us webm/opus; the server transcodes. Keeping the browser
// side dumb avoids shipping an encoder just to save a reference clip.
let rec, chunks = [], startedAt = 0, timer, audioCtx, analyser, rafId;
const btn = document.getElementById('rec-btn');
const timeEl = document.getElementById('rec-time');
const hintEl = document.getElementById('rec-hint');
const meter = document.getElementById('meter');
const playback = document.getElementById('playback');
const saveForm = document.getElementById('save-form');
const status = document.getElementById('save-status');
let blob = null;

function drawMeter() {
  const buf = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteTimeDomainData(buf);
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128);
  meter.style.width = Math.min(100, peak * 140) + '%';
  meter.className = peak > 0.92 ? 'clip' : peak < 0.06 ? 'low' : 'good';
  rafId = requestAnimationFrame(drawMeter);
}

btn.onclick = async () => {
  if (rec && rec.state === 'recording') {
    rec.stop();
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
  } catch (e) {
    hintEl.textContent = 'Microphone blocked: ' + e.message;
    return;
  }

  audioCtx = new AudioContext();
  analyser = audioCtx.createAnalyser();
  audioCtx.createMediaStreamSource(stream).connect(analyser);
  drawMeter();

  chunks = [];
  rec = new MediaRecorder(stream);
  rec.ondataavailable = e => chunks.push(e.data);
  rec.onstop = () => {
    clearInterval(timer);
    cancelAnimationFrame(rafId);
    stream.getTracks().forEach(t => t.stop());
    audioCtx.close();
    meter.style.width = '0%';
    blob = new Blob(chunks, { type: 'audio/webm' });
    playback.src = URL.createObjectURL(blob);
    playback.hidden = false;
    saveForm.hidden = false;
    btn.textContent = '● Record again';
    btn.classList.remove('recording');
  };

  rec.start();
  startedAt = Date.now();
  btn.textContent = '■ Stop';
  btn.classList.add('recording');
  timer = setInterval(() => {
    const s = (Date.now() - startedAt) / 1000;
    timeEl.textContent = s.toFixed(1) + 's';
    hintEl.textContent = s < 20 ? 'keep going — 20s minimum'
                       : s > 45 ? 'long enough, stop when you finish the sentence'
                       : 'good length';
  }, 100);
};

saveForm.onsubmit = async (e) => {
  e.preventDefault();
  if (!blob) return;
  status.textContent = 'Converting…';
  const fd = new FormData();
  fd.append('audio', blob, 'recording.webm');
  fd.append('name', saveForm.name.value);
  const res = await fetch('/voice/upload', { method: 'POST', body: fd });
  status.innerHTML = await res.text();
};
</script>`,
      ),
    );
  });

  app.get("/voice/audio/:name", async (c) => {
    const name = c.req.param("name").replace(/[^a-z0-9-]/gi, "");
    try {
      const buf = await fs.readFile(
        path.join(ROOT, "voices", `${name}-reference.wav`),
      );
      return c.body(buf, { headers: { "Content-Type": "audio/wav" } });
    } catch {
      return c.notFound();
    }
  });

  app.post("/voice/upload", async (c) => {
    const form = await c.req.formData();
    const file = form.get("audio");
    const name = String(form.get("name") || "my-voice").replace(/[^a-z0-9-]/gi, "");

    if (!(file instanceof File)) {
      return c.html(`<span class="bad">No audio received.</span>`);
    }

    const voicesDir = path.join(ROOT, "voices");
    await fs.mkdir(voicesDir, { recursive: true });

    const tmp = path.join(voicesDir, `.upload-${Date.now()}`);
    const out = path.join(voicesDir, `${name}-reference.wav`);
    await fs.writeFile(tmp, Buffer.from(await file.arrayBuffer()));

    // Mono 24 kHz is what the TTS conditions on. Transcoding here means the
    // browser can hand us whatever it likes.
    const code = await new Promise<number>((resolve) => {
      const p = spawn("ffmpeg", ["-y", "-i", tmp, "-ac", "1", "-ar", "24000", out], {
        stdio: "ignore",
      });
      p.on("close", resolve);
      p.on("error", () => resolve(127));
    });

    await fs.rm(tmp, { force: true });

    if (code !== 0) {
      return c.html(
        `<span class="bad">Could not convert that audio (ffmpeg exit ${code}).</span>`,
      );
    }

    const { size } = await fs.stat(out);
    const seconds = (size - 44) / (24000 * 2);
    const warn =
      seconds < 15
        ? ` <span class="warn-inline">Only ${seconds.toFixed(0)}s — 20s or more clones noticeably better.</span>`
        : "";

    return c.html(
      `<span class="ok-inline">Saved as <code>${name}</code> (${seconds.toFixed(0)}s).</span>${warn}`,
    );
  });
}
