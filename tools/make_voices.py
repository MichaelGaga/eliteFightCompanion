"""Records the coach's two voices, a man's and a woman's, while the app is being built, so the app needs no internet and never waits for a voice.

    python tools/make_voices.py web/public/say          (needs piper-tts, faster-whisper and numpy; GitHub does this)
    python tools/make_voices.py web/public/say --plain  (needs espeak-ng and numpy; a robot voice for trying things out)
"""
import difflib, json, re, shutil, subprocess, sys, tempfile, urllib.request, wave
from pathlib import Path

import numpy as np

WORDS = json.loads((Path(__file__).parent.parent / "web/src/model/combos.json").read_text())
CALLS = {c.replace(" ", "-"): ", ".join(WORDS["punches"][k]["name"].lower() for k in c.split()).capitalize() + "!" for part in WORDS["combos"].values() for c in part}
CALLS.update({k: punch["name"] + "!" for k, punch in WORDS["punches"].items()})
LINES = {
    **CALLS,
    **json.loads((Path(__file__).parent.parent / "web/src/model/calibration.json").read_text()),
    "back": "Step back, so I can see you from head to feet.", "closer": "Come a bit closer.",
    "side": "Turn side on. Face the bag, with the camera to your side.",
    "stretch": "Good, I can see you. Stretch both arms straight out in front of you.", "bend": "Now your guard. Gloves up, chin down, and hold it.",
    "jabs": "Good. Now throw three jabs, one at a time.", "crosses": "Nice. Now three crosses, one at a time.",
    "redo": "Let's do that again. Three jabs, one at a time.", "gloves": "Got it. Lift both gloves above your head to start.",
    "ready": "Get ready.", "lost": "I can't see you. Step back into the picture.", "time": "Time. Good round.",
    "chin": "Chin down!", "hands": "Hands up!", "both": "Hands up, chin down!",
}
VOICES = {  # Piper's clear ones, free to use. Every one of them is tried, and the one a listening program understands best gets the job
    "man": ["en_US-john-medium", "en_US-bryce-medium", "en_US-norman-medium", "en_GB-northern_english_male-medium"],
    "woman": ["en_US-kristin-medium", "en_GB-cori-high", "en_GB-jenny_dioco-medium"],
}
URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/{lang}/{place}/{name}/{quality}/{voice}.onnx"
PROBE = ["jab", "cross", "lhook", "rupper", "jab-cross", "lhook-rhook", "jab-rupper-lhook", "cross-lupper-cross", "jab-cross-jab-cross", "chin", "hands"]
RATE = 22050


def right(key):  # how long a call may take to say, in seconds
    names = [WORDS["punches"][k]["name"].split() for k in key.split("-")]
    parts = sum(len(w) for n in names for w in n) * 0.075  # about how long the letters take
    return max(0.2, parts * 0.55), 0.45 + parts * 1.6 + 0.16 * len(names)


def read(path):
    with wave.open(str(path)) as w:
        rate, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
    return x if rate == RATE else np.interp(np.arange(0, len(x) / rate, 1 / RATE), np.arange(len(x)) / rate, x)


def write(path, x):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def tune(x, curve):  # louder or softer per pitch: curve is [(Hz, dB)]
    f = np.fft.rfftfreq(len(x), 1 / RATE); return np.fft.irfft(np.fft.rfft(x) * 10 ** (np.interp(f, *zip(*curve)) / 20), len(x))


def tidy(path):  # made for a laptop's speakers in a big bare room: no boom, more of the consonants, quiet parts brought up, and no silence at either end so a call starts the moment it is played
    x = read(path); loud = np.where(np.abs(x) > 0.03 * np.abs(x).max())[0]; x = x[max(0, loud[0] - RATE // 100): loud[-1] + RATE // 20]
    x = tune(x, [(0, -30), (90, -18), (160, 0), (1200, 0), (2200, 5), (4500, 6), (7500, 3), (11025, 0)])
    hold = np.sqrt(np.convolve(x ** 2, np.ones(RATE // 50) / (RATE // 50), "same")) + 1e-6; x = x * (np.maximum(hold / hold.max(), 0.08) ** -0.45); fade = np.minimum(1, np.arange(len(x)) / 60); x = x * fade * fade[::-1]
    x = np.tanh(2.2 * x / np.abs(x).max()); write(path, 0.95 * x / np.abs(x).max()); return len(x) / RATE


def words(text):
    return re.sub(r"[^a-z ]", " ", text.lower().replace("upper cut", "uppercut")).split()


class Listener:  # Whisper, a program that writes down what it hears. It listens the way he does: through small speakers, with a noisy room around it
    def __init__(self):
        from faster_whisper import WhisperModel
        self.model = WhisperModel("base.en", device="cpu", compute_type="int8"); self.room = np.random.default_rng(1)

    def heard(self, path, text):  # 0 to 1: how much of it came across
        x = read(path); x = np.concatenate([np.zeros(RATE // 2), x, np.zeros(RATE // 2)]); small = tune(x, [(0, -40), (250, -20), (450, 0), (6000, 0), (9000, -20), (11025, -40)])
        noise = tune(self.room.standard_normal(len(x)), [(0, 0), (200, 0), (11025, -24)]); noise *= np.sqrt((small ** 2).sum() / max(1, (small != 0).sum() - RATE) / (noise ** 2).mean()) * 0.5  # about 6 dB under the voice
        y = small + noise; y = np.interp(np.arange(0, len(y) / RATE, 1 / 16000), np.arange(len(y)) / RATE, y).astype(np.float32)
        said, _ = self.model.transcribe(y / np.abs(y).max() * 0.9, language="en", beam_size=3, initial_prompt="Boxing calls: jab, cross, lead hook, rear hook, lead uppercut, rear uppercut. Chin down! Hands up!", condition_on_previous_text=False)
        got = " ".join(p.text for p in said); return difflib.SequenceMatcher(None, words(got), words(text)).ratio(), got.strip()


class Piper:
    def __init__(self, voice, work):
        from piper_tts import PiperVoice
        lang, name, quality = voice.split("-"); model = work / f"{voice}.onnx"
        for end in ("", ".json"):
            urllib.request.urlretrieve(URL.format(lang=lang[:2], place=lang, name=name, quality=quality, voice=voice) + end, str(model) + end)
        with urllib.request.urlopen(URL.format(lang=lang[:2], place=lang, name=name, quality=quality, voice="MODEL_CARD").removesuffix(".onnx")) as card:
            print(voice, "|", " ".join(l.strip("* ") for l in card.read().decode().splitlines() if re.search("licen[sc]e|url", l, re.I)))
        self.voice = PiperVoice.load(str(model))

    def __call__(self, text, path, slow):
        from piper_tts import SynthesisConfig
        with wave.open(str(path), "wb") as w:
            self.voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=slow))
        return tidy(path)


def record(who, out, work, ear):
    best = None
    for voice in VOICES[who]:
        try:
            say = Piper(voice, work); score = []
            for key in PROBE:
                path = work / "probe.wav"; say(LINES[key], path, 1.0); score.append(ear.heard(path, LINES[key])[0])
        except OSError as e:
            print("could not get", voice, e); continue
        score = sum(score) / len(score); print(f"{who}: {voice} understood {score:.0%}")
        if best is None or score > best[0]:
            best = (score, voice, say)
    if best is None:
        sys.exit(f"No voice for {who}")
    score, voice, say = best; print(f"{who}: {voice} it is"); full = 0
    for key, text in LINES.items():
        takes = []
        for n in range(6):  # one word alone can come out odd: take it again, a little slower, until it is understood
            path = work / f"take{n}.wav"; long = say(text, path, 1.0 + 0.06 * (n // 2)); least, most = right(key) if key in CALLS else (0.3, 7); fits = least - 0.05 < long < most + 0.05
            ratio, got = ear.heard(path, text); takes.append((fits, ratio, -n, path, long, got))
            if fits and ratio == 1: break
        fits, ratio, n, path, long, got = max(takes); shutil.copy(path, out / f"{key}.wav"); full += ratio == 1; print(f"  {key:30} {long:.2f} s, take {1 - n}, understood {ratio:.0%}{'' if ratio == 1 else ' as ' + got}")
        assert fits, f"{key} came out {long:.2f} s long"
    print(f"{who}: {full} of {len(LINES)} lines understood word for word"); assert full >= len(LINES) * 0.8, "too many lines are hard to make out"


def plain(who, out):
    for key, text in LINES.items():
        subprocess.run(["espeak-ng", "-v", "en-gb" if who == "man" else "en-gb+f3", "-s", "165", "-w", str(out / f"{key}.wav"), text], check=True); tidy(out / f"{key}.wav")


ear = None if "--plain" in sys.argv else Listener()
with tempfile.TemporaryDirectory() as tmp:
    for who in VOICES:
        out = Path(sys.argv[1]) / who; out.mkdir(parents=True, exist_ok=True); plain(who, out) if ear is None else record(who, out, Path(tmp), ear)
