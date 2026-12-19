#!/usr/bin/env bash
# One-command local reproduction for ContextLens for Jira (Codegeist 2026).
# Verifies the source tree from zero: install dependencies, run syntax checks,
# and run the engine test suite. No Atlassian account, site or network login is
# required for these checks. The offline demo lives at ../demo/index.html.
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Node/npm versions"
node --version
npm --version

echo "==> Installing dependencies (declared in package.json)"
npm install --no-audit --no-fund

echo "==> Syntax check every resolver/engine JS file"
npm run check

echo "==> Engine unit tests"
npm test

echo "==> Done. Tests run offline; see README.md for deploy and live verification details."
