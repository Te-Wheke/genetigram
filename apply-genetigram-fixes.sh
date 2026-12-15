#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="$HOME/Downloads/GenetiGram-fixed-source.zip"

if [[ ! -f package.json ]]; then
  echo "ERROR: Run this script from the GenetiGram project directory."
  exit 1
fi

if [[ ! -f "$ARCHIVE" ]]; then
  echo "ERROR: Cannot find $ARCHIVE"
  exit 1
fi

BACKUP="../GenetiGram-backup-before-typefix"
mkdir -p "$BACKUP"

echo "Backing up current project..."
cp -a package.json package-lock.json src "$BACKUP/"

echo "Applying corrected source files..."
unzip -o "$ARCHIVE" -d .

echo "Installing Three.js TypeScript declarations..."
npm install --save-dev @types/three

echo "Running project tests..."
npm run test

echo "Running TypeScript validation..."
npx tsc --noEmit

echo "Running production build..."
npm run build

echo "SUCCESS: GenetiGram validation and build completed."
