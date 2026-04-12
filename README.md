# agent-to-agent

A small CLI for delegating work from a Codex parent session to named child Codex sessions.

## Requirements

- Node.js 24+
- A working `codex` CLI login
- Run real child execution outside sandbox so Codex can access its native session files

## Install

```bash
npm install
```

## Commands

Register a child for the current parent session:

```bash
node src/cli.js register reviewer --label "design reviewer"
```

Send a short prompt as an argument:

```bash
node src/cli.js send reviewer "review this design"
```

Send a longer prompt through stdin:

```bash
cat prompt.txt | node src/cli.js send reviewer
```

List children for the current parent session:

```bash
node src/cli.js list
node src/cli.js list --json
```

## Notes

- Child names are unique per parent session.
- The first `send` creates the child Codex session; later sends resume it.
- Local metadata is stored under `~/.agent-to-agent/`.
- If a previous process crashes and leaves a child marked `running`, the next command auto-recovers that stale state when the stored pid is no longer alive.
