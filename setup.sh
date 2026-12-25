#!/usr/bin/env bash
# One-step setup for macOS and Linux: checks Node, installs everything, builds, and starts ScrapMatch.
# Run it from the project folder with:  bash setup.sh
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Get the LTS version from https://nodejs.org and run this again."
  exit 1
fi
if ! node -e "const v=process.versions.node.split('.').map(Number);process.exit((v[0]===22&&v[1]>=12)||v[0]>=24?0:1)"; then
  echo "ScrapMatch needs Node.js 22.12+ or 24+. Yours is: $(node -v)"
  echo "Get the LTS version from https://nodejs.org and run this again."
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "npm was not found. It comes with Node.js. Reinstall Node.js from https://nodejs.org and run this again."
  exit 1
fi

echo "Installing what ScrapMatch needs. This can take a minute..."
npm install
echo "Building ScrapMatch..."
npm run build
echo
echo "Setup finished. Starting ScrapMatch. Keep this window open while you use it. Press Ctrl+C to stop."
echo
node tools/serve-build.mjs --open || npm run dev -- --open
