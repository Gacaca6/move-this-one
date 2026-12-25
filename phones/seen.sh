#!/usr/bin/env bash
# seen.sh <result file> <page> [seconds]: waits until the phone says the page is showing.
for i in $(seq 1 "${3:-60}"); do grep -q "^SHOWN ?$2 " "$1" 2>/dev/null && { grep "^SHOWN ?$2 " "$1" | tail -1; exit 0; }; sleep 1; done; echo "FAIL $2 never showed"; exit 1
