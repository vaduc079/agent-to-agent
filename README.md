# agent-to-agent

A small CLI for delegating work from a parent session (Codex or Claude Code) to named child sessions (Codex or Claude Code).

## Requirements

- Node.js 20+
- A working `codex` CLI login and/or `claude` (Claude Code CLI) login depending on which backends you use
- Run real child execution outside sandbox so the backend CLI can access its native session files

## Install

```bash
npm install
```

```bash
mkdir -p ~/.local/bin
ln -sf "$(pwd)/src/cli.js" ~/.local/bin/agent-to-agent
```

## Commands

Register a child for the current parent session (default backend is `codex`):

```bash
agent-to-agent register reviewer --label "design reviewer"
agent-to-agent register reviewer --label "design reviewer" --backend claude
```

Send a short prompt as an argument:

```bash
agent-to-agent send reviewer "review this design"
```

Send a longer prompt through stdin:

```bash
cat prompt.txt | agent-to-agent send reviewer
```

List children for the current parent session:

```bash
agent-to-agent list
agent-to-agent list --json
```

## Notes

- Child names are unique per parent session.
- The first `send` creates the child backend session; later sends resume it.
- Local metadata is stored under `~/.agent-to-agent/`.
- If a previous process crashes and leaves a child marked `running`, the next command auto-recovers that stale state when the stored pid is no longer alive.
