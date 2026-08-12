/**
 * System requirement checks.
 *
 * Everything the pipeline needs is checked here, in one place, and reported as
 * plain data. The setup wizard renders it; `bun doctor` prints it. Nothing in
 * this file installs anything or writes to disk — a check that mutates the
 * machine is a check you cannot run twice.
 */

import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

export type CheckState = "ok" | "missing" | "wrong-version" | "degraded";

export interface Check {
  id: string;
  label: string;
  state: CheckState;
  /** What was found, e.g. "3.11.15" or "not on PATH". */
  detail: string;
  /** True when the pipeline cannot run at all without this. */
  required: boolean;
  /** Shown when state is not ok. */
  remedy?: string;
  /** Command the wizard can run to fix it, when one exists. */
  fixCommand?: string;
  /** Rough download size, for honest consent before a large fetch. */
  downloadSize?: string;
}

const ROOT = path.resolve(import.meta.dir, "../..");

/** Run a command, capture stdout. Never throws — absence is a valid answer. */
function run(
  cmd: string,
  args: string[],
): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    let out = "";
    let settled = false;
    const done = (code: number) => {
      if (!settled) {
        settled = true;
        resolve({ code, out: out.trim() });
      }
    };
    try {
      const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
      p.stdout?.on("data", (d) => (out += d));
      p.stderr?.on("data", (d) => (out += d));
      p.on("close", done);
      p.on("error", () => done(127));
      // A hung version probe should not hang the wizard.
      setTimeout(() => {
        p.kill();
        done(124);
      }, 8000);
    } catch {
      done(127);
    }
  });
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/** Directory size in bytes, best-effort. Used to detect partial model caches. */
async function dirSize(dir: string): Promise<number> {
  let total = 0;
  try {
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) total += await dirSize(full);
      else if (e.isFile()) total += (await fs.stat(full)).size.valueOf();
    }
  } catch {
    /* unreadable — treat as empty */
  }
  return total;
}

const brew = process.platform === "darwin";

async function checkFfmpeg(): Promise<Check> {
  const { code, out } = await run("ffmpeg", ["-version"]);
  if (code !== 0) {
    return {
      id: "ffmpeg",
      label: "FFmpeg",
      state: "missing",
      detail: "not on PATH",
      required: true,
      remedy: "FFmpeg does the audio mixing and final encode.",
      fixCommand: brew ? "brew install ffmpeg" : "sudo apt install -y ffmpeg",
    };
  }
  const v = out.match(/ffmpeg version (\S+)/)?.[1] ?? "unknown";
  return {
    id: "ffmpeg",
    label: "FFmpeg",
    state: "ok",
    detail: v,
    required: true,
  };
}

/**
 * Python is the fussy one: the TTS/alignment stack pins numpy 1.x, which
 * publishes no wheels for 3.13, so a 3.13 interpreter installs fine and then
 * fails at import. Check the venv's interpreter, not whatever `python3` is.
 */
async function checkPython(): Promise<Check> {
  const venvPy = path.join(ROOT, ".venv", "bin", "python");
  const hasVenv = await exists(venvPy);
  const probe = hasVenv ? venvPy : "python3";
  const { code, out } = await run(probe, ["--version"]);

  if (code !== 0) {
    return {
      id: "python",
      label: "Python 3.10–3.12",
      state: "missing",
      detail: "no interpreter found",
      required: true,
      remedy: "Install Python 3.12, then re-run setup.",
      fixCommand: brew ? "brew install python@3.12" : "sudo apt install -y python3.12 python3.12-venv",
    };
  }

  const v = out.match(/Python (\d+)\.(\d+)\.(\d+)/);
  const major = Number(v?.[1] ?? 0);
  const minor = Number(v?.[2] ?? 0);
  const version = v ? `${v[1]}.${v[2]}.${v[3]}` : out;

  if (major !== 3 || minor < 10 || minor > 12) {
    return {
      id: "python",
      label: "Python 3.10–3.12",
      state: "wrong-version",
      detail: `${version}${hasVenv ? " (in .venv)" : " (system)"}`,
      required: true,
      remedy:
        minor >= 13
          ? "Python 3.13+ cannot work: the pinned numpy 1.x has no 3.13 wheels, so install falls back to a source build and fails. Create the venv with 3.12."
          : "Too old for the TTS stack. Use 3.10 or newer.",
      fixCommand: brew ? "brew install python@3.12" : "sudo apt install -y python3.12 python3.12-venv",
    };
  }

  return {
    id: "python",
    label: "Python 3.10–3.12",
    state: hasVenv ? "ok" : "degraded",
    detail: `${version}${hasVenv ? " (in .venv)" : " (system — venv not created yet)"}`,
    required: true,
    remedy: hasVenv ? undefined : "The project virtualenv has not been created yet.",
    fixCommand: hasVenv ? undefined : `python3.12 -m venv "${ROOT}/.venv"`,
  };
}

/** Are the Python packages actually importable? Installed ≠ working. */
async function checkPythonDeps(): Promise<Check> {
  const venvPy = path.join(ROOT, ".venv", "bin", "python");
  if (!(await exists(venvPy))) {
    return {
      id: "pydeps",
      label: "TTS + alignment packages",
      state: "missing",
      detail: "virtualenv not created",
      required: true,
      remedy: "Create the virtualenv first, then install the pipeline.",
      fixCommand: `python3.12 -m venv "${ROOT}/.venv" && "${ROOT}/.venv/bin/pip" install -e "${ROOT}"`,
      downloadSize: "~2.5 GB",
    };
  }

  // Import rather than pip-list: perth in particular installs cleanly and then
  // fails at import when pkg_resources is absent, which is exactly the failure
  // a new user would otherwise hit only at narration time.
  const probe = [
    "-c",
    [
      "import chatterbox, whisperx, torch, perth",
      "assert perth.PerthImplicitWatermarker is not None, 'perth watermarker unavailable (setuptools/pkg_resources missing)'",
      "print(torch.__version__)",
    ].join("; "),
  ];
  const { code, out } = await run(venvPy, probe);

  if (code !== 0) {
    const missing = out.match(/No module named '([^']+)'/)?.[1];
    return {
      id: "pydeps",
      label: "TTS + alignment packages",
      state: "missing",
      detail: missing ? `cannot import ${missing}` : out.split("\n").pop() || "import failed",
      required: true,
      remedy: "Install the Python side of the pipeline.",
      fixCommand: `"${ROOT}/.venv/bin/pip" install -e "${ROOT}"`,
      downloadSize: "~2.5 GB",
    };
  }

  return {
    id: "pydeps",
    label: "TTS + alignment packages",
    state: "ok",
    detail: `torch ${out.split("\n").pop()}`,
    required: true,
  };
}

/** Model weights are downloaded on first narration, not at install time. */
async function checkModels(): Promise<Check> {
  const cache = path.join(os.homedir(), ".cache", "huggingface");
  const bytes = await dirSize(cache);
  const gb = bytes / 1e9;

  if (gb < 0.5) {
    return {
      id: "models",
      label: "Voice + alignment models",
      state: "missing",
      detail: "not downloaded",
      required: true,
      remedy:
        "Downloaded automatically on the first render. One-time cost; everything runs offline afterwards.",
      downloadSize: "~3 GB",
    };
  }
  if (gb < 2.5) {
    return {
      id: "models",
      label: "Voice + alignment models",
      state: "degraded",
      detail: `${gb.toFixed(1)} GB cached — likely partial`,
      required: true,
      remedy: "The rest downloads on the next render.",
      downloadSize: "~3 GB",
    };
  }
  return {
    id: "models",
    label: "Voice + alignment models",
    state: "ok",
    detail: `${gb.toFixed(1)} GB cached`,
    required: true,
  };
}

async function checkVoice(): Promise<Check> {
  const dir = path.join(ROOT, "voices");
  let refs: string[] = [];
  try {
    refs = (await fs.readdir(dir)).filter((f) => f.endsWith(".wav"));
  } catch {
    /* no voices dir */
  }

  if (refs.length === 0) {
    return {
      id: "voice",
      label: "Voice reference",
      state: "missing",
      detail: "no reference recorded",
      required: true,
      remedy: "Record 20–40 seconds of calm speech. This is what gets cloned.",
    };
  }
  return {
    id: "voice",
    label: "Voice reference",
    state: "ok",
    detail: refs.map((r) => r.replace(/-reference\.wav$/, "")).join(", "),
    required: true,
  };
}

/**
 * Keys are optional by design: without them the vector path still renders, you
 * just lose stock photo and music lookup.
 */
async function checkKeys(): Promise<Check> {
  let env = "";
  try {
    env = await fs.readFile(path.join(ROOT, ".env"), "utf8");
  } catch {
    /* no .env */
  }
  const set = ["PEXELS_API_KEY", "UNSPLASH_ACCESS_KEY", "PIXABAY_API_KEY"].filter(
    (k) => new RegExp(`^${k}=.+$`, "m").test(env),
  );

  return {
    id: "keys",
    label: "Stock media API keys",
    state: set.length ? "ok" : "degraded",
    detail: set.length ? `${set.length} of 3 set` : "none set — vector scenes unaffected",
    required: false,
    remedy: set.length
      ? undefined
      : "Optional. Only needed for stock photos and background music; vector scenes never use them.",
  };
}

export async function runChecks(): Promise<Check[]> {
  // Independent probes — run them together rather than serially.
  return Promise.all([
    checkFfmpeg(),
    checkPython(),
    checkPythonDeps(),
    checkModels(),
    checkVoice(),
    checkKeys(),
  ]);
}

/** Can the pipeline run at all? */
export function isReady(checks: Check[]): boolean {
  return checks.every((c) => !c.required || c.state === "ok" || c.state === "degraded");
}
