#!/usr/bin/env bash
set -euo pipefail

# GitHub's Azure mirror can stall browser dependency downloads until the job times out.
# Prefer the runner's official Ubuntu archive entry while retaining its fallbacks, but
# only when the archive answers: when runners cannot reach it, every apt request waits
# for it to time out before falling back, which also exhausts the job timeout.
if [ "${GITHUB_ACTIONS:-}" = true ] && [ -f /etc/apt/apt-mirrors.txt ]; then
  if curl --silent --fail --max-time 5 --output /dev/null \
    https://archive.ubuntu.com/ubuntu/dists/; then
    sudo sed -i '\|^https://archive\.ubuntu\.com/ubuntu/|s/priority:[0-9][0-9]*/priority:0/' /etc/apt/apt-mirrors.txt
  else
    echo "archive.ubuntu.com is unreachable; keeping the runner's mirror order." >&2
  fi
fi

if [ "$#" -eq 0 ]; then
  set -- chromium
fi
bunx --no-install playwright install --with-deps "$@"
