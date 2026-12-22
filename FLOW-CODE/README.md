<div align="center">

# FlowCode

**A Fast, Readable, Self-Hosted Native Programming Language for Linux x86-64 & Flowork OS**

Static W^X ELF64 binaries · Conservative Mark-Sweep GC · Deterministic `.flowc` Bytecode · `FLPK` v1 Packaging · Built-in LSP & Debugger · Bare-Metal Multiboot2 Kernel Mode

[![Platform](https://img.shields.io/badge/platform-Linux%20x86--64-0f172a?style=flat-square)](#quick-start)
[![Toolchain](https://img.shields.io/badge/toolchain-self--hosted%20native-2563eb?style=flat-square)](#toolchain-overview)
[![Binaries](https://img.shields.io/badge/ELF64-static%20W%5EX%20%C2%B7%200%20deps-059669?style=flat-square)](#why-flowcode)
[![Conformance](https://img.shields.io/badge/features-138%2F138%20supported-7c3aed?style=flat-square)](#verification--conformance)
[![Packaging](https://img.shields.io/badge/package-FLPK%20v1-ea580c?style=flat-square)](#deterministic-packaging)
[![Kernel Mode](https://img.shields.io/badge/bare--metal-Multiboot2%20%2F%20--flat-dc2626?style=flat-square)](#freestanding-bare-metal-mode)

[Quick Start](#quick-start) · [Language Tour](#language-tour) · [Toolchain](#toolchain-overview) · [Architecture](./ARCHITECT.md) · [Documentation](./doc/README.md) · [Roadmap](./doc/ROADMAP.md)

</div>

---

**FlowCode** is an indentation-based, statically checked, **self-hosted native programming language** engineered for **Flowork OS**. It compiles directly to standalone **static W^X Linux x86-64 ELF64 executables** with zero external linkers or runtime dependencies, ships a complete daily developer toolchain inside `bin/`, and includes an isolated `@no_std` **bare-metal kernel compiler** targeting Multiboot2 and flat binaries.

> Looking for systems programming without heavy external build chains? FlowCode gives you readable pipelines (`->`), explicit error handling (`Option`/`Result` + `| propagate`), tagged-union enums with exhaustive `match`, deterministic packaging (`FLPK` v1), and a self-hosted compiler that rebuilds itself byte-for-byte.

## Table of Contents

- [Why FlowCode?](#why-flowcode)
- [Language Tour](#language-tour)
- [Toolchain Overview](#toolchain-overview)
- [Quick Start](#quick-start)
- [Deterministic Packaging](#deterministic-packaging)
- [Freestanding Bare-Metal Mode](#freestanding-bare-metal-mode)
- [Verification & Conformance](#verification--conformance)
- [Repository Map](#repository-map)
- [Documentation](#documentation)
- [Security & Scope](#security--scope)
- [Roadmap](#roadmap)

---

## Why FlowCode?

| Capability | What FlowCode Delivers |
|---|---|
| **Self-hosted native compiler** | `bin/flowc` compiles itself (`compiler_fc/flowc.flow`) to a byte-identical fixed point (`1,084,772` B). |
| **Static W^X ELF64 output** | Two-segment `PF_R\|PF_X` + `PF_R\|PF_W` binaries with direct Linux syscalls — zero dynamic linker, zero external libc. |
| **Conservative Mark-Sweep GC** | 12 segregated free lists + immediate `munmap` reclamation for large allocations (`> 4096` B) keep RSS flat under heavy churn. |
| **Readable, explicit syntax** | Significant 4-space indentation, left-to-right data pipelines (`->`), explicit `Option`/`Result` handling, no hidden ambient exceptions. |
| **Complete daily toolchain** | Unified CLI (`flow`) bundling compiler, formatter, test runner, VM/debugger, JSON-RPC 2.0 LSP server, `FLPK` packager, and kernel compiler. |
| **Deterministic by design** | Reproducible `.flowc` (`FLWC` v1/v2) bytecode artifacts and zero-timestamp `FLPK` v1 bundles protected by FNV-1a64 integrity checks. |
| **Bare-metal ready** | `@no_std` / `@kernel_main` emits Multiboot2 ELF64 or raw `--flat` binaries with zero hosted OS syscalls. |

---

## Language Tour

### Functions, Pipelines & String Interpolation

```flow
use io

@greet name:string
    "Hello, $name!" -> io.show

@main
    "FlowCode" -> greet
```

### Tagged-Union Enums & Exhaustive `match`

```flow
use io

#ResultCode
    Ok value:int
    Missing

@render code:#ResultCode
    code -> match
        Ok v ->
            v -> back
        Missing ->
            0 -> back

@main
    ResultCode.Ok 27 -> code
    code -> render -> io.show
```

### Collections & Explicit Error Propagation

```flow
use collections
use io
use option

@find_item items:list<int> target:int
    items -> collections.find target | propagate
    items -> collections.find target -> back

@main
    [10, 20, 30] -> find_item 20 -> option.unwrap -> io.show
```

---

## Toolchain Overview

All **8 static W^X ELF64 binaries** ship prebuilt in `bin/` (total **`1,560,686` bytes**, verified by `bin/SHA256SUMS`):

| Binary | Size | Responsibility |
|---|---:|---|
| `bin/flow` | 39.9 KB | Unified CLI driver (`build`, `run`, `check`, `emit`, `fmt`, `test`, `debug`, `pkg`, `lsp`, `freestanding`, `version`) |
| `bin/flowc` | 1.08 MB | Self-hosted compiler, `.flowc` v1/v2 emitter, native x86-64 ELF64 codegen, and conservative mark-sweep GC |
| `bin/flow_fmt` | 41.0 KB | Deterministic 4-space source formatter (`--check`, `--write`, `--stdout`) |
| `bin/flow_test` | 42.6 KB | Native test runner with `#[test]` / `@test_*` discovery, `--flowc`, and `--json` output |
| `bin/flow_debug` | 159.5 KB | Bytecode inspector, disassembler, `FLWC` v1/v2 VM runner, and interactive debugger (`bt`, `locals`, breakpoints) |
| `bin/flow_lsp` | 80.9 KB | Zero-dependency JSON-RPC 2.0 Language Server over stdio (diagnostics, symbols, hover, definition, completion, formatting) |
| `bin/flow_pkg` | 58.9 KB | Deterministic `FLPK` v1 package tool (`pack`, `inspect`, `verify`, `unpack`) with tamper rejection |
| `bin/flow_freestanding` | 53.2 KB | Bare-metal `@no_std` / `@kernel_main` compiler emitting Multiboot2 ELF64 or raw `--flat` binaries |

---

## Quick Start

Requirements: **Linux `x86_64`**. No external compiler, linker, or runtime package is needed to run `bin/flow`.

```sh
# Check toolchain version
./bin/flow version

# Run an end-to-end FlowCode program
./bin/flow run examples/phase1/11-task-summary.flow

# Pass explicit CLI arguments after --
./bin/flow run examples/phase2/25-cli-args.flow -- alpha --beta 42

# Type-check while suppressing non-fatal warnings
./bin/flow check examples/phase2/08-queues.flow --no-warnings

# Build a standalone static W^X Linux x86-64 ELF64 binary
./bin/flow build examples/phase1/01-hello.flow -o /tmp/flowcode-hello --native
/tmp/flowcode-hello

# Format and run tests
./bin/flow fmt examples/phase1/01-hello.flow --check
./bin/flow test examples/phase1/01-hello.flow --json

# Inspect or debug bytecode
./bin/flow debug --help
```

### Rebuild the Self-Hosted Compiler (Fixed Point)

```sh
./bin/flowc build compiler_fc/flowc.flow -o /tmp/flowc_new1 --native
/tmp/flowc_new1 build compiler_fc/flowc.flow -o /tmp/flowc_new2 --native
cmp /tmp/flowc_new1 /tmp/flowc_new2 && sha256sum /tmp/flowc_new2
```

---

## Deterministic Packaging

`flow pkg` bundles FlowCode applications into reproducible **`FLPK` v1** archives with zero timestamps, sorted relative paths, per-file and archive-level FNV-1a64 checksums, capability bitmask metadata, and safe extraction against path traversal:

```sh
./bin/flow pkg pack examples/phase4/task_counter \
  -o /tmp/task_counter.flowpkg \
  --name task_counter \
  --version 0.1.0 \
  --entry flowapp.toml \
  --caps 1

./bin/flow pkg inspect /tmp/task_counter.flowpkg
./bin/flow pkg verify /tmp/task_counter.flowpkg
./bin/flow pkg unpack /tmp/task_counter.flowpkg /tmp/task_counter_out
```

---

## Freestanding Bare-Metal Mode

Compile `@no_std` / `@kernel_main` FlowCode programs into bootable **Multiboot2 ELF64** images or raw **`--flat`** binaries with **zero hosted OS syscalls**:

```sh
# Emit Multiboot2 ELF64 kernel (COM1 serial 0x3F8 + VGA 0xB8000)
./bin/flow freestanding examples/kernel/boot.flow /tmp/kernel.elf

# Emit raw flat binary with hardware port/MMIO/CPU intrinsics
./bin/flow freestanding examples/kernel/io_probe.flow /tmp/io_probe.bin --flat
```

Available hardware intrinsics inside freestanding mode: `port.in_u8`/`out_u8`, `mmio.read_u8/u32`, `mmio.write_u8/u32`, `cpu.cli`, `cpu.sti`, `cpu.invlpg`, `cpu.nop`, `cpu.pause`, and `cpu.hlt`.

---

## Verification & Conformance

Run the full automated verification and conformance suites:

```sh
sh scripts/verify.sh
python3 scripts/conformance.py
```

Current verified status:

- **`scripts/verify.sh`:** **`12/12` PASS** — `SHA256SUMS` (8/8), W^X static ELF64 headers (8/8), fixed-point `flowc` rebuild byte-identical, unified CLI, Phase 1 sweep (11/11), Phase 2 sweep (49/49 incl. multi-module imports), Phase 3 enum/match, GC 400k small-churn bounded RSS, `flow fmt` + `flow test --json`, `flow debug` VM parity + `flow lsp` stdio, `flow freestanding` Multiboot2 + negative `@no_std` check, and `flow pkg` `FLPK` v1 determinism/verify/unpack/tamper rejection.
- **`scripts/conformance.py`:** **`FLOWCODE_CONFORMANCE=PASS`** — `61/61` examples passing, `138/138` Supported features covered in `doc/FEATURE_MATRIX.md`, `GC_LARGE_256K` bounded RSS, and `flow_debug` VM-vs-native parity across 6 extra suites + interactive `backtrace`/`locals`.

Full release checksums and logs live in [doc/RELEASE_MANIFEST.md](./doc/RELEASE_MANIFEST.md) and [doc/TEST_RESULTS.md](./doc/TEST_RESULTS.md).

---

## Repository Map

```text
FLOW-CODE/
├── bin/            8 prebuilt static W^X ELF64 binaries + SHA256SUMS
├── compiler_fc/    self-hosted FlowCode compiler & toolchain source (53,877 lines)
├── examples/       phase1..phase4 demos, kernel/ (boot & io_probe), wasm/, ffi-c/
├── doc/            English user-facing specs, ROADMAP, DONE, FEATURE_MATRIX.md, logs
├── skill/          contributor & agent playbook (SKILL.md, RULES.md, HANDOFF.md)
├── scripts/        verify.sh, conformance.py, gen-flowc.py, measure-memory.sh, push-github.sh
├── editors/        VS Code grammar, language configuration, and commands
├── dashboard/      optional local developer explorer UI (127.0.0.1)
├── tools/          project upload & handoff utilities
├── archive/        frozen historical bootstrap snapshot (outside active build)
├── ARCHITECT.md    deep technical architecture and ABI specification
├── AGENTS.md       guide for AI coding assistants installing & writing FlowCode
└── README.md       project overview and quick start
```

---

## Documentation

| Document | Purpose |
|---|---|
| [ARCHITECT.md](./ARCHITECT.md) | Deep system architecture, module metrics, GC layout, ABI, and pipelines |
| [doc/FLOWCODE_V1_SPEC.md](./doc/FLOWCODE_V1_SPEC.md) | FlowCode v1 language and standard-library contract |
| [doc/RUNTIME_ABI_V1.md](./doc/RUNTIME_ABI_V1.md) | `.flowc` (`FLWC` v1/v2) artifact wire format and VM runtime ABI |
| [doc/NATIVE_ABI_V1.md](./doc/NATIVE_ABI_V1.md) | Linux x86-64 ELF64 W^X ABI, calling convention, and GC internals |
| [doc/FFI_ABI_V1.md](./doc/FFI_ABI_V1.md) | Versioned opaque C FFI ABI v1 (`doc/ffi-c/flowcode_ffi.h`) |
| [doc/FREESTANDING_SPEC.md](./doc/FREESTANDING_SPEC.md) | Bare-metal `@no_std` / `@kernel_main` specification |
| [doc/THREAT_MODEL_V1.md](./doc/THREAT_MODEL_V1.md) | Security scope, boundaries, and operational guidance |
| [doc/FEATURE_MATRIX.md](./doc/FEATURE_MATRIX.md) | Canonical 221-entry feature audit (`138` Supported · `5` Partial · `78` Deferred) |
| [doc/RELEASE_MANIFEST.md](./doc/RELEASE_MANIFEST.md) | Active 8-binary release manifest and SHA-256 checksums |
| [doc/DONE.md](./doc/DONE.md) | Summary of completed milestones and 138 supported features |
| [doc/ROADMAP.md](./doc/ROADMAP.md) | Open work only (83 remaining inventory items + Phase 4, 5, 6, 7D) |

---

## Security & Scope

FlowCode v1 is **not an OS sandbox for untrusted code**. Native executables enforce W^X memory protection (`LOAD R E` + `LOAD RW`, no `RWE`), `O_NOFOLLOW` leaf-symlink checks on writes, FNV-1a64 integrity checks on `.flowc`/`FLPK`, and path-traversal guards during `flow pkg unpack`, but run directly with the invoking user's OS privileges. Run untrusted programs inside a container or isolated account. See [doc/THREAT_MODEL_V1.md](./doc/THREAT_MODEL_V1.md).

---

## Roadmap

Active development tracks four priorities in [doc/ROADMAP.md](./doc/ROADMAP.md):

1. **83 remaining inventory entries:** close the 5 `PARTIAL` entries (`#011`, `#033`, `#151`, `#155`, `#177`) and implement the 78 `DEFERRED` language/stdlib features.
2. **Phase 4 — Desktop GUI & Flowork OS Apps:** wire native Slint UI host integration and complete `.flowpkg` application lifecycle (`examples/phase4/task_counter/`).
3. **Phase 5 — Security Hardening:** default-deny capability enforcement across all tools, Ed25519 package signing, and coverage-guided fuzzing CI.
4. **Phase 6 & 7D — Portability & Kernel Boot:** native WebAssembly target, ARM64/Windows planning, and live QEMU boot verification for `examples/kernel/boot.flow`.

---

*Built as an independent self-hosted native language for Flowork OS.*
