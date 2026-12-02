#!/usr/bin/env bash
# Yoken installer
#   curl -fsSL https://raw.githubusercontent.com/engineeredbyangelo/yoken/main/install.sh | bash
set -euo pipefail

# Prebuilt package from the latest GitHub Release (no build tools needed).
PKG="https://github.com/engineeredbyangelo/yoken/releases/latest/download/yoken.tgz"
MIN_NODE=20

say()  { printf '\033[36m›\033[0m %s\n' "$*"; }
fail() { printf '\033[31m✖\033[0m %s\n' "$*" >&2; exit 1; }

# 1. Node.js 20+ and npm are required.
command -v node >/dev/null || fail "Node.js ${MIN_NODE}+ is required. Install it from https://nodejs.org and re-run."
command -v npm  >/dev/null || fail "npm is required (it usually ships with Node.js)."
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge "$MIN_NODE" ] || fail "Node.js ${MIN_NODE}+ required, found $(node -v)."

# 2. Install globally. If the global folder needs sudo, use ~/.local instead.
prefix=$(npm prefix -g)
if [ -w "$prefix/lib" ] 2>/dev/null || [ -w "$prefix" ]; then
  say "Installing Yoken with npm…"
  npm install -g "$PKG" --no-fund --no-audit --loglevel=error
  bin_dir="$prefix/bin"
else
  prefix="$HOME/.local"
  say "Installing Yoken to $prefix (no sudo needed)…"
  npm install -g "$PKG" --prefix "$prefix" --no-fund --no-audit --loglevel=error
  bin_dir="$prefix/bin"
fi

# 3. Make sure the command is reachable.
say "Installed $("$bin_dir/yoken" --version 2>/dev/null || echo yoken) to $bin_dir"
case ":$PATH:" in
  *":$bin_dir:"*) say "Run: yoken" ;;
  *)
    say "Add Yoken to your PATH, then open a new terminal:"
    echo "    echo 'export PATH=\"$bin_dir:\$PATH\"' >> ~/.bashrc"
    ;;
esac
