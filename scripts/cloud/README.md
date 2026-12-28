# Cloud environments

What an agent's cloud environment needs to work on this repository, whichever tool runs it.

- [`setup.sh`](setup.sh) installs the pinned Bun and Node, the dependencies, and Chromium, then builds the packages. It is safe to run again.
- [`hosts.txt`](hosts.txt) lists the sites the environment must allow.

## Set up a tool

The script lives here only, so an environment never holds an old copy of it.

| Tool        | Setup                                                                                                                  | Allowed sites                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Claude Code | Name the environment `Altertable Data App`. Setup script: `timeout 280 bash data-app/scripts/cloud/setup.sh \|\| true` | Network access: Limited, with package managers. Paste `hosts.txt` |
| Codex       | Setup script, and maintenance script: `bash scripts/cloud/setup.sh`                                                    | Turn on agent internet access, then add `hosts.txt`               |
| Cursor      | None: it reads [`.cursor/environment.json`](../../.cursor/environment.json)                                            | Add `hosts.txt` to the network allowlist in its dashboard         |
| Another     | Run `bash scripts/cloud/setup.sh` in the checkout, on x64 Ubuntu or Debian with `curl`, `tar`, and root or `sudo`      | Add `hosts.txt`                                                   |

Claude Code keeps the result for later sessions only when the script takes under about five minutes, hence the limit. Each session then runs the script again, from the hook in [`.claude/settings.json`](../../.claude/settings.json), to finish or update the checkout, and shows the agent its report.

## Run what needs Docker

The SQL-backed browser tests, `bun run dev:playground`, and `bun run dev:app --mock` start a public mock image, so they need Docker but no login. The setup neither installs Docker nor starts it. Where the machine has it, as Claude Code's does, start `dockerd` in the background as root, then check it with `bun run doctor`. Everything else works without it.

Leave lakehouse credentials out of cloud environments: the mock needs none.

## Allow another site

When the network refuses a site that the work needs, add it to `hosts.txt`, in order, and commit it with the task. Then allow it in the current environment's settings: no tool reads the file from here.
