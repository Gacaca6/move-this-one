#!/usr/bin/env bash
# Opens the app in Chrome on a running Android emulator. System pop-ups are switched off, because they covered the page.
mkdir -p shots; adb reverse tcp:8095 tcp:8095; adb shell settings put global window_animation_scale 0; adb shell settings put global hide_error_dialogs 1; adb shell settings put secure immersive_mode_confirmations confirmed
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
adb shell "echo 'chrome --disable-fre --no-default-browser-check --no-first-run --disable-notifications' > /data/local/tmp/chrome-command-line"; adb shell am set-debug-app --persistent com.android.chrome
open() { adb shell am start -W -a android.intent.action.VIEW -d "'$1'" com.android.chrome > /dev/null; sleep "${2:-6}"; }
# Takes a picture once the page says it is showing, and fails if it never does.
view() { open "http://localhost:8095/?$1" 1; bash phones/seen.sh android.txt "$1" || code=1; sleep 2; adb exec-out screencap -p > "shots/android-$1.png"; }
killed() { adb logcat -b events -d | grep "am_kill" | grep "com.android.chrome,0,depends on provider com.google.android.gms"; }
adb shell dumpsys package com.android.chrome | grep -m1 versionName
# A freshly started emulator is overloaded: Google Play Services freezes, Android closes it, and Chrome is closed with it. So let it settle, and start again if that happens.
sleep 60; code=1
for try in 1 2 3; do
  adb logcat -b events -c; : > android.txt; open "http://localhost:8095/blank.html" 15; open "http://localhost:8095/?run" 5
  for i in $(seq 1 160); do grep -q '^RESULT' android.txt && break; [ $((i % 5)) = 0 ] && [ -n "$(killed)" ] && break; sleep 3; done
  if grep -q '^RESULT' android.txt; then bash phones/wait.sh android.txt 1; code=$?; break; fi
  echo "try $try: no result. $(killed | head -1)"; tail -3 android.txt; adb exec-out screencap -p > "shots/android-stopped-$try.png"; adb shell am force-stop com.android.chrome; sleep 20
done
adb shell am force-stop com.android.chrome; sleep 2
for v in sample pick letter; do view $v; done; grep -E '^PAGE ERROR' android.txt || true; ! grep -q 'PAGE ERROR' android.txt || code=1
exit $code
