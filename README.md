# Elite Fight Companion

Calls combos out loud, watches your bag work through the webcam, and shows a tick or a cross for each call. A sister app to [FitBal](https://github.com/MichaelGaga/fitBal).

**[Download for Windows](https://github.com/MichaelGaga/eliteFightCompanion/releases/latest)**. It updates itself after that.

![A jab cross, ticked](docs/tick.png)

This first version is a test of one thing: can a webcam judge a jab and a cross well enough that you agree with it 9 times in 10? One two minute round, hands-free from the first bell to the last. Afterwards you see every call again and say whether the camera was right.

## How it works

- **Tracker.** Google's MediaPipe finds 33 points on your body in every webcam picture, on your PC.
- **Judge.** A small model (`web/src/model/taught.json`) looks at 0.4 seconds of those points and says how much it looks like a jab or cross from each hand. `web/src/model/judge.js` turns that into punches, and punches into a tick or a cross.
- **Coach.** `web/src/model/coach.js` checks you are in view and side on, learns which hand leads from three jabs and three crosses, then runs the round.
- **Program.** A small Go server (`server/`) shows the app in its own window and keeps your rounds in `%APPDATA%\EliteFight\rounds`. It answers your PC only.

The video is never saved. Nothing is sent anywhere except the check for a newer version. The body tracker would send usage counts to Google, and the app blocks that.

## What it cannot do yet

- See you from behind the bag. The camera has to be to your side.
- Tell a hook from a jab. It knows which hand went out, and when.
- Kicks, move sets, free bag work and phones. Those come after this test passes.

## Build it

`./build.sh` on Linux, with Node 22, Go, go-winres, NSIS and piper-tts. GitHub does this on every push, plays two whole rounds against a recorded boxer in real Edge, installs, updates and uninstalls on a real Windows PC, and puts new versions on Latest.

To release: change `server/version.txt` and `release-notes.md`, then push to main.

## Thanks to

- [MediaPipe](https://github.com/google-ai-edge/mediapipe) Pose Landmarker, Apache 2.0 (`web/public/track`)
- The CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), whose recorded boxers taught the judge and star in the tests
- [MakeHuman](http://www.makehumancommunity.org)'s CC0 body, which those recordings move
- [Piper](https://github.com/OHF-Voice/piper1-gpl), which records the voice when the app is built
