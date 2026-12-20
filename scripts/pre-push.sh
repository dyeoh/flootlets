#!/bin/sh
# pre-push hook (installed by simple-git-hooks, see package.json): refuses a
# push to main and a push that would publish a merge commit.
#
# Why: main only changes through squash-merged pull requests, because
# release-please reads each squash commit's title to pick the next version.
# GitHub's ruleset enforces the same on the server; this catches it before
# the push, when fixing it is a local rebase rather than a rejected push.
#
# Git runs it as `pre-push <remote> <url>` and writes one line per ref to
# stdin: `<local ref> <local oid> <remote ref> <remote oid>`.
set -eu

zero=0000000000000000000000000000000000000000
status=0

while read -r local_ref local_oid remote_ref remote_oid; do
  # Checked before anything else so deleting or force-pushing main is
  # refused too, not only an ordinary push.
  if [ "$remote_ref" = refs/heads/main ]; then
    echo "pre-push: refusing to push to main. Open a pull request instead; it is squash-merged." >&2
    status=1
    continue
  fi

  # A deletion publishes no commits, so there is nothing to inspect.
  [ "$local_oid" = "$zero" ] && continue

  # Only the commits this push adds matter: anything already on a remote is
  # history (main has merge commits from before squash-only), so exclude
  # every remote-tracking ref, plus the remote's tip when git knows it, in
  # case the remote-tracking refs are stale.
  if [ "$remote_oid" != "$zero" ] && git cat-file -e "$remote_oid^{commit}" 2>/dev/null; then
    merges=$(git rev-list --merges "$local_oid" --not --remotes "$remote_oid")
  else
    merges=$(git rev-list --merges "$local_oid" --not --remotes)
  fi

  if [ -n "$merges" ]; then
    echo "pre-push: $local_ref contains merge commits, which would break linear history:" >&2
    for commit in $merges; do
      echo "  $(git log -1 --format='%h %s' "$commit")" >&2
    done
    echo "Rebase instead (git rebase origin/main), then push again." >&2
    status=1
  fi
done

exit "$status"
