"""Records the coach's voice while the app is being built, so the app needs no internet and never waits for a voice.

    python tools/make_voices.py web/public/say          (needs piper-tts and numpy; GitHub does this)
    python tools/make_voices.py web/public/say --plain  (needs espeak-ng; a robot voice for trying things out)
"""
import subprocess, sys, tarfile, tempfile, urllib.request, wave
from pathlib import Path

LINES = {
    "jab": "Jab!", "cross": "Cross!", "jabcross": "Jab, cross!",
    "back": "Step back, so I can see you from head to feet.", "closer": "Come a bit closer.",
    "side": "Turn side on. Face the bag, with the camera to your side.",
    "jabs": "Good, I can see you. Now throw three jabs, one at a time.", "crosses": "Nice. Now three crosses, one at a time.",
    "redo": "Let's do that again. Three jabs, one at a time.", "gloves": "Got it. Lift both gloves above your head to start.",
    "ready": "Get ready.", "lost": "I can't see you. Step back into the picture.", "time": "Time. Good round.",
}
VOICES = [("cori", "high"), ("cori", "medium"), ("alba", "medium")]  # British English, the first that downloads
URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/{n}/{q}/en_GB-{n}-{q}.onnx"

SPARE = "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-gb-southern_english_female-low.tar.gz"  # Piper's own older copy


def get_voice(work):
    for name, quality in VOICES:
        model = work / f"{name}-{quality}.onnx"
        try:
            for end in ("", ".json"):
                urllib.request.urlretrieve(URL.format(n=name, q=quality) + end, str(model) + end)
            print("voice:", name, quality); return model
        except OSError as e:
            print("could not get", name, quality, e)
    urllib.request.urlretrieve(SPARE, work / "spare.tar.gz")
    with tarfile.open(work / "spare.tar.gz") as t:
        t.extractall(work / "spare", filter="data")
    print("voice: southern_english_female low"); return next((work / "spare").rglob("*.onnx"))


def piper(work):
    from piper_tts import PiperVoice, SynthesisConfig
    voice = PiperVoice.load(str(get_voice(work)))

    def record(text, path, quick):
        with wave.open(str(path), "wb") as w:
            voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=0.88 if quick else 1.0))
    return record


def plain(text, path, quick):
    subprocess.run(["espeak-ng", "-v", "en-gb", "-s", "190" if quick else "165", "-w", str(path), text], check=True)


def tidy(path):  # cut the silence off both ends, so a call starts the moment it is played, and make every line equally loud
    import numpy as np
    with wave.open(str(path)) as w:
        rate, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float)
    loud = np.where(np.abs(x) > 0.02 * np.abs(x).max())[0]
    x = x[max(0, loud[0] - rate // 100): loud[-1] + rate // 20]
    x = np.clip(x * (0.92 * 32767 / np.abs(x).max()), -32767, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(x.tobytes())
    return len(x) / rate


out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    record = plain if "--plain" in sys.argv else piper(Path(tmp))
    for key, text in LINES.items():
        call = key in ("jab", "cross", "jabcross"); record(text, out / f"{key}.wav", call); long = tidy(out / f"{key}.wav"); print(f"{key:9} {long:.2f} s")
        assert 0.15 < long < (1.4 if call else 7), f"{key} came out {long:.2f} s long"
