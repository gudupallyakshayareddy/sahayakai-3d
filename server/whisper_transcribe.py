"""
Local Whisper transcription helper for SahayakAI 3D.
Install once:  pip install faster-whisper
Usage:         python server/whisper_transcribe.py <audio-file> [language|auto]
The Node backend spawns this process and reads the final JSON line from stdout.
"""
import json
import os
import sys

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "audio file path is required"}))
        return 1
    audio_path = sys.argv[1]
    language = sys.argv[2] if len(sys.argv) > 2 else "auto"
    if not os.path.exists(audio_path):
        print(json.dumps({"error": "audio file not found"}))
        return 1
    try:
        from faster_whisper import WhisperModel
    except Exception as exc:
        print(f"faster-whisper is not installed: {exc}", file=sys.stderr)
        return 2
    model_size = os.environ.get("WHISPER_MODEL", "small")
    try:
        model = WhisperModel(model_size, device="cpu", compute_type="int8")
        lang_arg = None if language in ("", "auto", "None") else language
        segments, info = model.transcribe(audio_path, language=lang_arg, vad_filter=True, beam_size=3)
        text = " ".join((seg.text or "").strip() for seg in segments).strip()
        if not text:
            print("No speech detected in the recording.", file=sys.stderr)
            return 3
        print(json.dumps({"text": text, "language": getattr(info, "language", None) or lang_arg or "auto"}))
        return 0
    except Exception as exc:
        print(f"Whisper transcription failed: {exc}", file=sys.stderr)
        return 4

if __name__ == "__main__":
    raise SystemExit(main())
