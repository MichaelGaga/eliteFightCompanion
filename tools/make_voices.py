"""Records the coach's voice while the app is being built, so the app needs no internet and never waits for a voice.

    python tools/make_voices.py web/public/say          (needs piper-tts and numpy; GitHub does this)
    python tools/make_voices.py web/public/say --plain  (needs espeak-ng; a robot voice for trying things out)
"""
import json, shutil, subprocess, sys, tarfile, tempfile, urllib.request, wave
from pathlib import Path

WORDS = json.loads((Path(__file__).parent.parent / "web/src/model/combos.json").read_text())
CALLS = {c.replace(" ", "-"): ", ".join(WORDS["punches"][k]["name"].lower() for k in c.split()).capitalize() + "!" for part in WORDS["combos"].values() for c in part}
LINES = {
    **CALLS,
    "back": "Step back, so I can see you from head to feet.", "closer": "Come a bit closer.",
    "side": "Turn side on. Face the bag, with the camera to your side.",
    "stretch": "Good, I can see you. Stretch both arms straight out in front of you.", "bend": "Now your guard. Gloves up, chin down, and hold it.",
    "jabs": "Good. Now throw three jabs, one at a time.", "crosses": "Nice. Now three crosses, one at a time.",
    "redo": "Let's do that again. Three jabs, one at a time.", "gloves": "Got it. Lift both gloves above your head to start.",
    "ready": "Get ready.", "lost": "I can't see you. Step back into the picture.", "time": "Time. Good round.",
    "chin": "Chin down!", "hands": "Hands up!", "both": "Hands up, chin down!",
}
VOICES = [("cori", "high"), ("cori", "medium"), ("alba", "medium")]  # British English, the first that downloads
URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/{n}/{q}/en_GB-{n}-{q}.onnx"

SPARE = "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-gb-southern_english_female-low.tar.gz"  # Piper's own older copy




def right(key):  # a call has to be short and sharp: how long it may take to say, in seconds
    names = [WORDS["punches"][k]["name"].split() for k in key.split("-")]
    parts = sum(len(w) for n in names for w in n) * 0.075  # about how long the letters take
    return max(0.2, parts * 0.55), 0.35 + parts * 1.35 + 0.12 * len(names)



def voices(work):  # each voice in turn, as a model file
    for name, quality in VOICES:
        model = work / f"{name}-{quality}.onnx"
        try:
            for end in ("", ".json"):
                urllib.request.urlretrieve(URL.format(n=name, q=quality) + end, str(model) + end)
        except OSError as e:
            print("could not get", name, quality, e); continue
        yield f"{name} {quality}", model
    urllib.request.urlretrieve(SPARE, work / "spare.tar.gz")
    with tarfile.open(work / "spare.tar.gz") as t:
        t.extractall(work / "spare", filter="data")
    yield "southern_english_female low", next((work / "spare").rglob("*.onnx"))


def piper(work):
    from piper_tts import PiperVoice, SynthesisConfig
    for name, model in voices(work):
        voice = PiperVoice.load(str(model))

        def record(text, path, quick):
            with wave.open(str(path), "wb") as w:
                voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=0.88 if quick else 1.0))
        takes = {}
        for key in CALLS:  # one word alone can come out odd, so take several and keep the middle one of the good ones
            good = []; least, most = right(key)
            for i in range(5):
                path = work / f"{key}-{i}.wav"; record(LINES[key], path, True); long = tidy(path)
                if least <= long <= most: good.append((long, path))
            print(name, key, "good takes:", len(good), "of 5"); takes[key] = sorted(good)
        if all(len(t) >= 2 for t in takes.values()):
            print("voice:", name); return record, {k: t[len(t) // 2][1] for k, t in takes.items()}
    sys.exit("No voice says the calls well enough")


def plain(text, path, quick):
    subprocess.run(["espeak-ng", "-v", "en-gb", "-s", "190" if quick else "165", "-w", str(path), text], check=True)


def tidy(path):  # cut the silence off both ends, so a call starts the moment it is played, and make every line equally loud
    import numpy as np
    with wave.open(str(path)) as w:
        rate, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float)
    loud = np.where(np.abs(x) > 0.03 * np.abs(x).max())[0]
    x = x[max(0, loud[0] - rate // 100): loud[-1] + rate // 20]
    x = np.clip(x * (0.92 * 32767 / np.abs(x).max()), -32767, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(x.tobytes())
    return len(x) / rate


out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    record, takes = (plain, {}) if "--plain" in sys.argv else piper(Path(tmp))
    for key, text in LINES.items():
        path = out / f"{key}.wav"
        if key in takes: shutil.copy(takes[key], path)
        else: record(text, path, key in CALLS)
        long = tidy(path); print(f"{key:9} {long:.2f} s"); least, most = right(key) if key in CALLS else (0.3, 7)
        assert least - 0.05 < long < most + 0.05, f"{key} came out {long:.2f} s long"
