#!/bin/bash
# Builds EliteFight-Setup.exe. Needs Node 22+, Go 1.24+, go-winres and NSIS 3 (makensis, with its amd64 parts as on Ubuntu).
# Also piper-tts, faster-whisper and numpy for the voices, or VOICE=--plain and espeak-ng for a robot one while trying things out.
# Usage: ./build.sh [work folder]     Leaves EliteFight.exe, EliteFight-Setup.exe and EliteFight-Setup.zip there.
#        ./build.sh <work folder> test   also makes what the tests need, in <work folder>/test
set -e
here="$(cd "$(dirname "$0")" && pwd)"; work="${1:-$here/.build}"; ver="$(tr -d '[:space:]' < "$here/server/version.txt")"
mkdir -p "$work/web" "$work/server"; cp -r "$here/web/." "$work/web/"; cp -r "$here/server/." "$work/server/"
[ -f "$work/web/public/say/woman/cal-done.wav" ] || python3 "$here/tools/make_voices.py" "$work/web/public/say" $VOICE
(cd "$work/web" && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && npx vite build --logLevel warn)
rm -rf "$work/server/dist"; cp -r "$work/web/dist" "$work/server/dist"
cd "$work/server"

windows() { # version, output folder, extra linker flags
  mkdir -p "$2"; echo "$1" > version.txt
  go-winres make --arch amd64 --file-version "$1.0" --product-version "$1.0"
  GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui $3" -o "$2/EliteFight.exe" .
  (cd "$here/installer" && makensis -V2 -DVERSION="$1" -DEXE="$2/EliteFight.exe" -DOUT="$2/EliteFight-Setup.exe" elitefight.nsi)
}

if [ "$2" = test ]; then
  standin="-X main.releaseAPI=http://127.0.0.1:5399/release.json -X main.downloads=http://127.0.0.1:5399/"
  windows 0.0.1 "$work/test/old" "$standin"      # an old copy that asks a stand-in for GitHub
  windows 0.0.1 "$work/test/old-live" ""         # an old copy that asks the real GitHub
  windows "$ver" "$work/test/same" "$standin"
  go build -ldflags "$standin" -o "$work/test/elitefight" .   # this version for this computer
fi
windows "$ver" "$work" ""
rm -f "$work/EliteFight-Setup.zip"; (cd "$work" && python3 -m zipfile -c EliteFight-Setup.zip EliteFight-Setup.exe)
echo "Built EliteFight $ver in $work"
