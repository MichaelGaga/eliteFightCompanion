# Elite Fight Companion

Calls combos out loud, watches your bag work through the webcam, and shows a tick or a cross for each call. A sister app to [FitBal](https://github.com/MichaelGaga/fitBal).

**[Download for Windows](https://github.com/MichaelGaga/eliteFightCompanion/releases/latest)**. It updates itself after that.

![A combo, ticked](docs/tick.png)

Six punches (jab, cross, hooks and uppercuts from both hands) in 31 combos, from singles up to fives. A round is two minutes and hands-free from the first bell to the last. Every round is recorded on your PC, a second video with the tracker drawn on is made right after it, and you can watch any of them back with each call, punch and tick drawn over the video.

It is still proving one thing: can a webcam judge punches well enough that you agree with it 9 times in 10? After a round you can say whether each tick or cross was right.

You can also pick any video you already have, and get a copy with the tracker drawn on.

## How it works

- **Tracker.** Google's MediaPipe finds 33 points on your body in every webcam picture, on your PC. It runs in a worker of its own (`web/src/hooks/eye.js`), or two that take turns when a test at the start shows that is quicker (`eyes.js`). The newest picture always goes next, so it never falls behind.
- **Judge.** A small model (`web/src/model/taught.json`) looks at 0.4 seconds of those points and says how much it looks like a punch from each hand. `web/src/model/judge.js` turns that into punches, and punches into a tick or a cross.
- **Bag.** `web/src/model/bag.js` finds the bag by its movement and watches for the jolt of a hit. That says when a punch landed. The glove nearest the bag, the shoulders and the judge say which hand it was. With a bag that never moves, the judge works alone, and then a lead hand that paws at the bag to find the distance is not held against you.
- **Ear.** `web/public/ear.js` measures loudness 200 times a second, and `web/src/model/ear.js` picks out thuds, ignoring the app's own voice and bell. It gets no say until the thuds line up with punches the camera is sure of.
- **Reach.** `web/src/model/reach.js` learns where your fist lands, so a feint that stops short does not count. It also decides whether the bag backs up your arms enough to have a say.
- **Gloves.** `web/src/model/gloves.js` learns the look of your gloves from arms that are raised or hanging, and finds them again when your hands are up at your face. This is for the dots you see.
- **Form.** `web/src/model/form.js` checks your chin and your guard after each combo, against the guard you showed it at the start. The chin is how far your nose sits above your shoulders. A hand counts as low only when both the body tracker and the glove finder put it there. It never changes a tick.
- **Coach.** `web/src/model/coach.js` checks you are in view and side on, learns how long your arms are and what your guard looks like (stretch, then guard up with the chin down), learns which hand leads from three jabs and three crosses, then runs the round.
- **Combos.** They are all in `web/src/model/combos.json`. The voice is recorded from that same list when the app is built.
- **Drawing on a video.** `web/src/hooks/onVideo.js` reads the file picture by picture with [Mediabunny](https://mediabunny.dev), tracks each one, and writes a new MP4.
- **Program.** A small Go server (`server/`) shows the app in its own window and keeps your rounds in `%APPDATA%\EliteFight\rounds` and your videos in `Videos\Elite Fight`. It answers your PC only.

Videos stay on your PC. The microphone only measures how loud the room is, on your PC, and is never recorded. You can switch it off. Nothing is sent anywhere except the check for a newer version. The body tracker would send usage counts to Google, and the app blocks that.

## What it cannot do yet

- See you from behind the bag. The camera has to be to your side.
- Tell a hook from an uppercut or a straight punch. It checks which hand landed, and in what order. We tried, and a webcam from the side named them right too rarely to be fair.
- Always keep the glove dots on dark gloves in front of dark shelves. Light on you or brighter gloves help. The ticks do not hang on the dots.
- See a hand that is hidden behind your other arm, like the lead hand during a cross. The guard check leaves it out.
- Kicks, free bag work and phones. Those come later.

## Build it

`./build.sh` on Linux, with Node 22, Go, go-winres, NSIS, piper-tts and faster-whisper. GitHub does this on every push, plays two whole rounds against a recorded boxer in real Edge, installs, updates and uninstalls on a real Windows PC, and puts new versions on Latest.

To release: change `server/version.txt` and `release-notes.md`, then push to main.

## Thanks to

- [MediaPipe](https://github.com/google-ai-edge/mediapipe) Pose Landmarker, Apache 2.0 (`web/public/track`)
- The CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), whose recorded boxers taught the judge and star in the tests. It has few hooks and no clear uppercuts, so for those the boxers' arms were given a made-up path
- [MakeHuman](http://www.makehumancommunity.org)'s CC0 body, which those recordings move
- [Piper](https://github.com/OHF-Voice/piper1-gpl), which records the voices when the app is built, and [faster-whisper](https://github.com/SYSTRAN/faster-whisper), which listens to every line to check it can be made out
