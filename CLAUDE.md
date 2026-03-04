# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Package Manager

This project uses **pnpm**. Always use `pnpm` instead of `npm` or `yarn`.

## Build Commands

```bash
pnpm install            # Install dependencies
pnpm build              # Build TypeScript (Node.js daemon)
pnpm build:native       # Build Rust CLI (requires Rust via rustup.rs)
```

## Testing

### TypeScript Tests (Vitest)
```bash
pnpm test               # Run all tests
pnpm test:watch         # Watch mode
```

### Rust Tests
```bash
cd cli && cargo test                                    # Unit tests (~320 tests)
cd cli && cargo test e2e -- --ignored --test-threads=1  # E2E tests (requires Chrome)
```

### Linting
```bash
cd cli && cargo fmt -- --check   # Check Rust formatting
cd cli && cargo clippy           # Rust lint
pnpm format:check                # Check TypeScript formatting
pnpm typecheck                   # TypeScript type checking
```

## Architecture

agent-browser is a headless browser automation CLI for AI agents with a client-daemon architecture:

1. **Rust CLI** (`cli/src/`) - Fast native binary that parses commands and communicates with the daemon
2. **Node.js Daemon** (`src/`) - Default daemon using Playwright for browser automation
3. **Native Daemon** (`cli/src/native/`) - Experimental pure Rust daemon using direct CDP

### Dual Implementation Paths

The codebase maintains two parallel daemon implementations. When modifying browser automation logic, **changes must be made in both paths**:

| Node.js Path | Native Path |
|---|---|
| `src/actions.ts` | `cli/src/native/actions.rs` |
| `src/browser.ts` | `cli/src/native/browser.rs` |
| `src/daemon.ts` | `cli/src/native/daemon.rs` |
| `src/protocol.ts` | `cli/src/native/cdp/client.rs` |
| `src/snapshot.ts` | `cli/src/native/snapshot.rs` |
| `src/state-utils.ts` | `cli/src/native/state.rs` |

New commands must be implemented in both paths, or stubbed in native with `"Not yet implemented: {action}"`.

### Key Source Files

- `cli/src/main.rs` - CLI entry point and command parsing
- `cli/src/commands.rs` - Command definitions
- `cli/src/output.rs` - Help text and output formatting
- `cli/src/flags.rs` - CLI flag parsing
- `src/daemon.ts` - Node.js daemon entry point
- `src/actions.ts` - Playwright action implementations
- `src/browser.ts` - Browser lifecycle management

## Documentation Requirements

When adding or changing user-facing features (flags, commands, env vars), update **all** of:

1. `cli/src/output.rs` - `--help` output
2. `README.md` - Options table and feature sections
3. `skills/agent-browser/SKILL.md` - AI agent instructions
4. `docs/src/app/` - Next.js docs site (use HTML `<table>` syntax, not markdown tables)

## Code Style

- No emojis in code, output, or documentation. Unicode symbols (✓, ✗, →, ⚠) are acceptable.
- CLI colored output uses `cli/src/color.rs` (respects `NO_COLOR` env var). No hardcoded ANSI codes.
- CLI flags must use kebab-case (`--auto-connect`, not `--autoConnect`).
