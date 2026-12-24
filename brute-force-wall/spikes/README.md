# brute-force-wall Phase 0 spikes

Run 2026-12-18 on Claude Code 2.1.346, macOS, with the user's normal plugins and MCP servers
loaded. Each headless run used `claude -p --output-format stream-json --verbose`; token counts
come from [`usage.py`](usage.py), which reads the stream-json traces.

## Spike 4: does `agent.spawn` override the model and deny spawns? **Yes, both.**

[`spawn-probe/`](spawn-probe) is a mod that forces every subagent onto Haiku and denies a spawn
whose description contains `DENYME`. It was loaded with `--plugin-dir` into a Sonnet lead.

- **Override:** the lead asked for `model: 'sonnet'`. The hook rewrote it, `next` answered
  `claude-haiku-5-5`, the trace's subagent messages are from Haiku, and the cost split shows
  Haiku. The subagent itself said it ran as Haiku.
- **Deny:** the lead's tool result was `Subagent spawn denied by a plugin: bfw-spawn-probe:
  refused (spike)`, and nothing ran.
- **`agent.report`:** it fired with `agentId, subagentType, status, provider, text`, so the mod
  can parse subagent workers' reports.
- **Not tested:** workflow `agent()` spawns, which need a workflow run.

## Spike 3: what does a session start cost against a subagent with the same brief?

The brief was the same small read-only task in both cases. "First prompt" is the size of the
thread's first model call, which is what it pays just to start.

| Start | Model | First prompt | Cost of the run |
|---|---|---|---|
| fresh `claude -p`, default tools | Haiku | 51.5k | $0.0115 (×2 runs, identical) |
| fresh `claude -p`, default tools | Sonnet | 50.7k (24.8k from cache) | $0.122 (×2) |
| subagent of a Sonnet lead | Haiku | 41.8k | ≈ $0.004 |
| subagent of a Sonnet lead | Sonnet | 41.8k (0 from cache) | ≈ $0.12 |

**Start cost doesn't separate the two.** A subagent starts only about 18% smaller than a fresh
session. So the routing threshold should rest on *isolation* (does the task need its own branch,
worktree or machine?), not on start cost.

**What does move start cost is the worker's launch config** (Haiku, one `OK` reply each):

| Launch config | First prompt |
|---|---|
| default | 51.5k |
| no MCP servers (`--strict-mcp-config --mcp-config '{"mcpServers":{}}'`) | 46.1k |
| no MCP, no skills (`--disable-slash-commands`) | 45.8k |
| no MCP, only `--tools "Bash,Read,Edit,Write,Glob,Grep,Agent,Skill"` | **28.3k** |

Restricting the built-in tools cuts a worker's start prompt by 45%. The driver should launch
workers with the tools the task needs and no MCP servers unless the task needs one.

**Cache sharing.** Fresh sessions of the same model share about 25k tokens of cached prefix.
`--exclude-dynamic-system-prompt-sections` did not raise that across worktrees: sessions in
four different folders read 24.8k, 24.8k, 24.8k and 25.7k from cache, with and without the
flag.

**Cache-write rates.** The costs fit a main thread writing cache at the 1-hour rate (2× input)
and a subagent at the 5-minute rate (1.25×). Spike 5 checks this directly.

**Headless runs need `< /dev/null`.** Without it, every run first waits 3 s on stdin and prints a
warning.

## Spike 5: an idle worker and the cache TTL

**Setup.** A headless Haiku lead spawned a Haiku subagent, ran `sleep 420` (7 minutes with no
model calls), then continued the subagent with `SendMessage`. The cache columns come from each
call's `usage.cache_creation` in the trace:

| Thread | Call | Cache read | Cache write | Write TTL |
|---|---|---|---|---|
| main | first | 24.8k | 21.9k | 1 h |
| sub | first | 21.5k | 18.6k | 5 min |
| sub | before the gap | 46.8k | 2.3k | 5 min |
| main | before the gap | 46.8k | 8.1k | 1 h |
| *7 min idle* | | | | |
| main | after the gap | **54.8k** | 0.4k | 1 h |
| sub (continued) | after the gap | **0** | **49.3k** | 5 min |

- **A session's main thread caches for 1 hour.** After 7 idle minutes it still read everything
  from cache.
- **A subagent caches for 5 minutes.** Continued after 7 minutes, it re-wrote its whole 49k
  context at 1.25× input, which costs more than starting a fresh subagent (about 40k).
- **Idle costs no tokens.** Nothing was billed during the gap; an idle worker costs only the
  resources it holds.

**For the reuse rule:**

- a *subagent* worker may be continued only within about 5 minutes of its last call;
- a *session* worker (`claude -p --resume`, or a follow-up to a local session) may be continued
  within about an hour;
- past those, a fresh worker with a pointer brief is cheaper.

## Spikes 1–2: cloud workers

### From the docs

Source: code.claude.com, read by a docs agent; not yet seen in a run.

- **Carried into an Anthropic-hosted cloud session:** the repo's `.claude/settings.json` hooks,
  plus its deny and ask rules, in a session with one repository.
- **Not carried:** marketplaces and plugins the repo declares in `extraKnownMarketplaces` and
  `enabledPlugins`. Plugins reach a cloud session only by being added to the claude.ai account
  (claude.ai/customize/plugins), so **a mod can't be relied on in a cloud worker** unless the
  user adds the plugin there.
- **Starting:** `claude --cloud "task"` clones the current branch, so push it first. It prints
  the session id and link.
- **Reading, finishing, stopping, archiving from the CLI:** reading a cloud session's messages,
  checking whether it has finished, and stopping it are not documented for the CLI. Archive and
  delete are web only. `claude -p "msg" --cloud <id>` queues a follow-up message.
- **Idle:** the VM pauses after a few minutes without activity and may be reclaimed. Cloud
  sessions count toward plan usage, and there is no separate VM charge.

### Seen in a run

- **`claude --cloud "task"` won't run headless:** "--cloud requires an interactive terminal".
  Scripts can start sessions only in **self-hosted** environments
  (`claude -p "task" --environment ccpool_…`). So the CLI driver can't start Anthropic-hosted
  cloud workers. The routes left are:
  - the desktop-app driver (`start_session` with `target: "cloud"`), which starts from the lead's
    own pushed branch;
  - a cloud scheduled task (`RemoteTrigger`), whose runs can be read with `list_runs` and
    `get_run_log`;
  - a self-hosted environment.
### The cloud run

`claude --cloud` was started from an interactive terminal tab in a clone on `bfw/spike-0`. The
branch carried three probes:

- repo hooks that log `SessionStart` and `Stop` to `.bfw-probe/hooks.log`;
- a deny rule on `tests/acceptance/**`;
- a mod (declared in the repo) that adds a `probe` tool.

| Probe | Result |
|---|---|
| Repo `SessionStart` hook | **Ran:** `session-start remote=true` |
| Repo `Stop` hook | **Ran:** `stop remote=true`, written after the turn |
| `CLAUDE_CODE_REMOTE` | `true` |
| Repo deny rule `Edit(/tests/acceptance/**)` | **Enforced:** "File is in a directory that is denied by your permission settings." |
| Repo-declared mod's `probe` tool | **Not loaded:** ToolSearch found no match, as the docs said |
| Worker's report | Committed `.bfw/report.json` on `bfw/spike-0-worker` and pushed it. The lead read it with `git fetch` and `git show`, a path the CLI driver can use. |

**Other things seen:**

- **Timing:** the session was created at 20:09 UTC, made its first tool call at 20:11 (about 2
  minutes to provision) and finished at 20:12.
- **The user's claude.ai plugins came along:** the MCP servers of the design and figma plugins
  were loaded, and all failed with `ERR_PROXY_TUNNEL 403` under the environment's network
  rules. Cloud workers carry the user's synced plugins; their tools are listed but can't
  connect.
- **The cloud environment adds its own Stop hook:** "There are untracked files in the
  repository. Please commit and push these changes". It fired on the untracked
  `.bfw-probe/`, and the worker declined because its brief said to commit only the report. So
  worker briefs must keep scratch out of the tree (gitignored or outside the repo), or this
  hook pushes it.
- **Commit author:** the worker committed as `Claude <noreply@anthropic.com>` with a
  `Claude-Session:` trailer linking the session.
- **Reading the run:** `list_events` (the app's tool) read the whole run. From a script, only
  the pushed branch is readable.

## Local workers

`claude --bg` already does most of the local worker lifecycle, so the local driver should use
it rather than managing worktrees by hand:

- `claude --bg -w <name> -p …` starts a worker in its own worktree;
- `claude agents --json` lists workers;
- `claude logs`, `claude stop` and `claude rm` read, stop and remove them.

`rm` removes the worktree only if that's safe. It reports unpushed commits or uncommitted work
and asks for `--discard-unpushed <commit>@<worktree-id>` before discarding any. That matches
cleanup rule 3.

**Seen in a run:**

- **`claude --bg` refuses an untrusted workspace** ("Workspace not trusted. Run `claude` … once
  and accept the trust prompt"). It suits the user's own repos, which are already trusted, but
  not throwaway eval repos.
- **`claude -p -w <name>` works untrusted.** It made `.claude/worktrees/<name>` on a new branch
  `<name>`, the worker committed there, and **the worktree and branch were left behind when the
  process exited**. The driver has to ledger and remove them itself. So the driver has two
  modes:
  - `--bg`, with `claude rm`, in trusted repos;
  - `-p -w`, with ledgered git cleanup, everywhere else, evals included.
- **The safe git forms refuse to lose work:**
  - `git worktree remove` without `--force` refused a worktree with an untracked file
    ("contains modified or untracked files"). It removed a clean one, and the branch kept the
    worktree's commit.
  - `git branch -d` refused that unmerged branch ("not fully merged").

  So rule 3's order (commit WIP and push, remove the worktree, delete the branch only once it
  is merged) rests on git's own checks.

## Cleanup of the spikes themselves

- **`--no-session-persistence` still leaves data behind.** Each spike run left a project
  folder in `~/.claude/projects`: empty ones, or subagent `.meta.json` files. The failed `--bg`
  attempt also left a project entry in `~/.claude.json`.
- **`claude purge -y <path>` removes all of it for one exact path.** `--dry-run` lists it first:
  transcripts, file history and the `~/.claude.json` entry. The ledger should therefore record
  each worker's working folder, and cleanup should purge eval workspaces by exact path, never
  with `--all`.
- **What was removed here:**
  - the spikes' 8 workspace paths, purged;
  - the 4 local scratch folders, deleted, together with the `bfw-p-probe` worktree branch
    inside one of them.
- **After the cloud run:** the cloud clone was purged (which also dropped its folder trust)
  and deleted.
- **Remote branches:** `bfw/spike-0` and `bfw/spike-0-worker` were deleted from GitHub after
  the user's yes.
- **Still live:** cloud session `session_01Q88F7GduC4Kp4w76aWx7AU`. It can only be archived in
  the app or on the web, so that is the user's.
