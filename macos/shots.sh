#!/bin/sh
# Retake the landing page's pictures of the app (landing/shots/*.webp): the real views with example calls, light and dark,
# wide and phone width. Nothing comes on screen. Needs cwebp.
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "${tmp:?}"' EXIT
xcrun swiftc -swift-version 5 -parse-as-library Millie/Desk.swift Millie/Feed.swift Millie/Helper.swift Millie/Views.swift shots/Shots.swift -o "$tmp/shots"
"$tmp/shots" "$tmp"
for name in app app-dark app-phone app-phone-dark; do
  cwebp -quiet -q 90 "$tmp/$name.png" -o "../landing/shots/$name.webp"
done
ls -l ../landing/shots
