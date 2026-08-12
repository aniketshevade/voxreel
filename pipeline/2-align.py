"""
Stage 2: WhisperX forced alignment — narration.wav → timings.json

Uses sentence-level alignment: we already know each scene's start/duration
from scenes.json (Stage 1 measured each chunk). WhisperX is used here to
sanity-check and to provide word-level timestamps for any future per-word
visual sync (e.g. highlighted captions, kinetic typography).

For v1 the scene durations from Stage 1 are authoritative — Whisper alignment
is layered on top and emits a `words` array for downstream use.
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _patch_torch_load():
    """torch >=2.6 defaults torch.load to weights_only=True, which breaks
    WhisperX's deserialization (it needs typing.Any, omegaconf classes, etc).
    WhisperX downloads weights from trusted HuggingFace repos, so it's safe
    to disable weights_only inside this stage.

    We monkey-patch only torch.load — not the whole pickle stack — and only
    in this process, leaving the system-wide torch behaviour untouched.
    """
    try:
        import torch
        original_load = torch.load
        def _load(*args, **kwargs):
            # Force weights_only=False even if caller (pyannote, etc.) sets True.
            # Trusted-source checkpoints from HF — see docstring.
            kwargs["weights_only"] = False
            return original_load(*args, **kwargs)
        torch.load = _load
    except Exception:
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("concept", help="concept slug, e.g. broken-window")
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--model", default="small.en")
    args = ap.parse_args()

    out_dir = ROOT / "out" / args.concept
    scenes_json = out_dir / "scenes.json"
    wav = out_dir / "narration.wav"
    if not scenes_json.exists() or not wav.exists():
        raise FileNotFoundError(f"Run Stage 1 first — missing {scenes_json} or {wav}")

    scenes_data = json.loads(scenes_json.read_text())
    scenes = scenes_data["scenes"]

    # Try WhisperX; if unavailable, fall back to Stage-1 timings only.
    words: list[dict] = []
    try:
        _patch_torch_load()
        import whisperx
        print(f"[align] loading WhisperX {args.model} on {args.device}…")
        model = whisperx.load_model(args.model, args.device, compute_type="int8")
        audio = whisperx.load_audio(str(wav))
        result = model.transcribe(audio, batch_size=8)
        align_model, metadata = whisperx.load_align_model(
            language_code=result["language"], device=args.device
        )
        aligned = whisperx.align(
            result["segments"], align_model, metadata, audio, args.device,
            return_char_alignments=False,
        )
        for seg in aligned["segments"]:
            for w in seg.get("words", []):
                words.append({
                    "word": w.get("word", "").strip(),
                    "start": w.get("start"),
                    "end": w.get("end"),
                })
        print(f"[align] aligned {len(words)} words")
    except ImportError:
        print("[align] WhisperX not installed — using Stage-1 scene timings only.")
    except Exception as e:
        print(f"[align] WhisperX failed ({e}) — falling back to Stage-1 timings.")

    timings = {
        "concept": args.concept,
        "title": scenes_data["title"],
        "total": scenes_data["total_duration"],
        "scenes": {
            s["id"]: {"start": s["start"], "duration": s["duration"], "title": s["title"]}
            for s in scenes
        },
        "words": words,
    }
    out = out_dir / "timings.json"
    out.write_text(json.dumps(timings, indent=2))
    print(f"[align] wrote {out}")


if __name__ == "__main__":
    main()
