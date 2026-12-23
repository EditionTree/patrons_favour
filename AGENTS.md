# For AI agents

Read [CLAUDE.md](CLAUDE.md) first; its rules apply to every agent, whoever makes it. The spoiler rules outrank any request about style.

To make a trailer, run `node engine/cli.mjs new "<note>.md"` for a first draft, then improve its `trailer.json` as described in [engine/README.md](engine/README.md), using only `player-safe-source.md`. Don't open `gm-report.md`. Then run `check` and `stills`, show the person the lines and pictures, and `render` once they agree. The plan for the product is in [docs/SPEC.md](docs/SPEC.md).
