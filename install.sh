#!/usr/bin/env bash
# Yoken installer
#   curl -fsSL https://raw.githubusercontent.com/engineeredbyangelo/yoken/main/install.sh | bash
set -euo pipefail

# Prebuilt package from the latest GitHub Release (no build tools needed).
# YOKEN_PKG overrides the package source (useful for testing a local build).
PKG="${YOKEN_PKG:-https://github.com/engineeredbyangelo/yoken/releases/latest/download/yoken.tgz}"
MIN_NODE=20

# Same art as src/ui/logo.ts. Keep them in sync.
logo() {
  local colors=(51 45 39 33 99 135) i=0
  while IFS= read -r line; do
    printf '\033[38;5;%sm%s\033[0m\n' "${colors[$i]}" "$line"; i=$((i + 1))
  done <<'ART'
██╗   ██╗ ██████╗ ██╗  ██╗███████╗███╗   ██╗
╚██╗ ██╔╝██╔═══██╗██║ ██╔╝██╔════╝████╗  ██║
 ╚████╔╝ ██║   ██║█████╔╝ █████╗  ██╔██╗ ██║
  ╚██╔╝  ██║   ██║██╔═██╗ ██╔══╝  ██║╚██╗██║
   ██║   ╚██████╔╝██║  ██╗███████╗██║ ╚████║
   ╚═╝    ╚═════╝ ╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝
ART
}

say()  { printf '\033[36m›\033[0m %s\n' "$*"; }
fail() { printf '\033[31m✖\033[0m %s\n' "$*" >&2; exit 1; }

echo; logo; echo
printf '\033[1mInstalling Yoken\033[0m: an open source harness that helps humans work better with AI agents.\n\n'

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

# 3. Welcome + next steps.
version=$("$bin_dir/yoken" --version 2>/dev/null || echo "")
echo
printf '\033[32m✔\033[0m \033[1mYoken %s is installed.\033[0m Welcome!\n\n' "$version"
echo "Yoken is a transparent coding agent: you see every prompt, tool call and"
echo "token, and it asks before editing files or running commands."
echo
printf '\033[1mNext steps\033[0m\n'
# The command that puts $1 on the PATH for the user's shell (zsh is the macOS default).
path_command() {
  case "$(basename "${SHELL:-}")" in
    zsh)  echo "echo 'export PATH=\"$1:\$PATH\"' >> ~/.zshrc" ;;
    fish) echo "fish_add_path $1" ;;
    bash)
      # macOS terminals start login shells, which read ~/.bash_profile, not ~/.bashrc.
      if [ "$(uname -s)" = Darwin ]; then echo "echo 'export PATH=\"$1:\$PATH\"' >> ~/.bash_profile"
      else echo "echo 'export PATH=\"$1:\$PATH\"' >> ~/.bashrc"; fi ;;
    *)    echo "echo 'export PATH=\"$1:\$PATH\"' >> ~/.profile" ;;
  esac
}

step=1
case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *)
    printf '  %s  Add Yoken to your PATH, then open a new terminal:\n' "$step"
    printf '       \033[36m%s\033[0m\n' "$(path_command "$bin_dir")"
    step=$((step + 1))
    ;;
esac
printf '  %s  Start it:                 \033[36myoken\033[0m          (no API key? it opens a demo)\n' "$step"; step=$((step + 1))
printf '  %s  Connect a model, any one of:\n' "$step"; step=$((step + 1))
printf '       \033[36mexport OPENROUTER_API_KEY=…\033[0m   hundreds of models, one key\n'
printf '       \033[36mexport ANTHROPIC_API_KEY=…\033[0m    or  \033[36mOPENAI_API_KEY=…\033[0m\n'
printf '       \033[36myoken -p ollama\033[0m               free, runs locally\n'
printf '  %s  See every option:         \033[36myoken --help\033[0m\n' "$step"
echo
echo "Docs & source: https://github.com/engineeredbyangelo/yoken"
