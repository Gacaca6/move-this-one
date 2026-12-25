#!/usr/bin/env bash
# Waits for the walk-through result, prints it, and fails if any step failed.
for i in $(seq 1 "${2:-150}"); do grep -q '^RESULT' "$1" 2>/dev/null && break; sleep 2; done
cat "$1" 2>/dev/null || echo "no answer from the phone"; grep -q '^RESULT ALL PASS' "$1" && ! grep -q 'PAGE ERROR' "$1"
