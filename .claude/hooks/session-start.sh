#!/bin/bash
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(git -C "$(dirname "$0")" rev-parse --show-toplevel)}"

# The container ships an older Node major than `.node-version`, and some tests
# need the newer `Intl` API. Install the latest release of that major from
# nodejs.org, check it against SHASUMS256, and link its binaries into
# `~/.local/bin`, which comes before the system Node on PATH. A failed install
# does not stop the hook, because the session can work on the system Node.
# The `||` caller turns off `set -e` in the function, so each step chains on `&&`.
install_node() {
  local arch url tmp tar home status
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64) arch=arm64 ;;
    *) arch=$(uname -m) ;;
  esac
  url="https://nodejs.org/dist/latest-v$1.x"
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/SHASUMS256.txt" "$url/SHASUMS256.txt" &&
    tar=$(grep -o "node-v[0-9.]*-linux-$arch\.tar\.xz$" "$tmp/SHASUMS256.txt") &&
    curl -fsSL -o "$tmp/$tar" "$url/$tar" &&
    (cd "$tmp" && grep " $tar\$" SHASUMS256.txt | sha256sum -c --quiet) &&
    home="$HOME/.local/${tar%.tar.xz}" &&
    mkdir -p "$home" "$HOME/.local/bin" &&
    tar -xJf "$tmp/$tar" -C "$home" --strip-components=1 &&
    ln -sfn "$home"/bin/* "$HOME/.local/bin/"
  status=$?
  rm -rf "$tmp"
  return "$status"
}
node_major=$(tr -d 'v \n' <.node-version)
if [ "$(node --version | cut -d. -f1)" != "v$node_major" ]; then
  install_node "$node_major" || echo "session-start: Node $node_major install failed" >&2
fi
export PATH="$HOME/.local/bin:$PATH"

# A cloud session starts from a shallow clone. `test:changed` runs
# `git merge-base HEAD origin/main`, which fails on a shallow history, and the
# pre-push gate then stops before Vitest starts. The full history is about
# 63 MB. A failed fetch does not stop the hook, because the session can work
# without it.
if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then
  git fetch --unshallow origin main || echo "session-start: git fetch --unshallow failed" >&2
fi

# The global pnpm switches to the `packageManager` version on its first run,
# but it skips the `preinstall` of that version. The native binary then stays
# a shebang-less placeholder, and turbo, which does not retry ENOEXEC under
# `sh`, cannot spawn `pnpm`. Run the skipped `install.js` to link the binary.
pnpm --version >/dev/null
pnpm_version=$(node -p "require('./package.json').packageManager.split('@')[1]")
pnpm_dir="${PNPM_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/pnpm}/.tools/pnpm/$pnpm_version/node_modules/pnpm"
if [ -f "$pnpm_dir/pnpm" ] && [ "$(head -c 4 "$pnpm_dir/pnpm")" != $'\x7fELF' ]; then
  (cd "$pnpm_dir" && node install.js)
fi

pnpm install --prefer-offline

# The container ships Chromium builds for its own Playwright version, and the
# pinned Playwright asks for other build numbers. Link each missing build
# number to the shipped build of the same browser. Skip this step when the
# browser folder does not exist.
browsers_dir="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"
if [ -d "$browsers_dir" ]; then
  node -e '
    const { createRequire } = require("node:module")
    const path = require("node:path")
    const req = createRequire(require.resolve("playwright/package.json", { paths: ["packages/ui"] }))
    const core = path.dirname(req.resolve("playwright-core/package.json"))
    for (const b of require(path.join(core, "browsers.json")).browsers) {
      if (b.name.startsWith("chromium")) console.log(b.name.replaceAll("-", "_"), b.revision)
    }
  ' | while read -r browser revision; do
    [ -e "$browsers_dir/$browser-$revision" ] && continue
    shipped=$(find "$browsers_dir" -maxdepth 1 -type d -name "$browser-[0-9]*" | sort -V | tail -n 1)
    if [ -n "$shipped" ]; then
      ln -sfn "$shipped" "$browsers_dir/$browser-$revision"
    fi
  done
fi

# The hook starts no background job to warm the Turbo or Vitest caches. A
# warmup saved only a small part of the time of the first `pnpm check`. It
# used about as much memory as the gate. A push during the warmup thus ran out
# of memory (exit 137). `session-start-warmup-boundary.test.ts` holds this rule.
