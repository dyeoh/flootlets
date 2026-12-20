#!/bin/sh
# Sets up a clone for working on flootlets. `bun install` runs it (the
# `prepare` script), so every clone gets it without anyone remembering;
# `bun run setup` runs it again by hand.
#
# Why: history on main stays linear (squash merges only), so a local merge
# commit is always a mistake. Making git fast-forward only turns the
# accidental `git pull` merge into an error that says to rebase, and the
# pre-push hook catches any merge commit made some other way.
set -eu

# A copy without git metadata (a tarball, a Docker layer) has no hooks or
# config to set, and installing dependencies there must still work.
if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "setup: not a git checkout, skipping git hooks and config"
  exit 0
fi

# Installs the hooks listed under "simple-git-hooks" in package.json.
simple-git-hooks

# Repo-local (not --global), so it changes nothing outside this clone.
git config pull.ff only
git config merge.ff only
echo "setup: git hooks installed; pull and merge are fast-forward only"
