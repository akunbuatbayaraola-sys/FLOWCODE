# FlowCode Architecture Specification

This document is the authoritative technical architecture reference for **FlowCode**, a self-hosted native programming language and x86-64 toolchain built for **Flowork OS**. It details every subsystem, compiler source module, binary artifact, wire format, runtime ABI, memory manager, security boundary, and verification gate in the active repository.

For a user-facing overview and quick start, see [README.md](./README.md).

---

## 1. High-Level System Architecture

```text
                           FlowCode Source (.flow)
                                     |
                                     v
                         +------------------------+
                         |  bin/flow (CLI driver) |
                         +------------------------+
                           |   |   |   |   |   |
        +------------------+   |   |   |   |   +---------------------+
        |                      |   |   |   |                         |
        v                      v   |   v   v                         v
+---------------+   +-----------+  |  +-----------+        +-------------------+
|  bin/flowc    |   | flow_fmt  |  |  | flow_lsp  |        | flow_freestanding |
| Self-Hosted   |   | Formatter |  |  | JSON-RPC  |        | @no_std /         |
| Compiler + GC |   +-----------+  |  | stdio LSP |        | @kernel_main      |
+---------------+                  |  +-----------+        +-------------------+
   |         |                     v                          |             |
   |         |               +-----------+                    v             v
   |         |               | flow_test |             Multiboot2 ELF64   --flat
   |         |               | #[test] & |             (0xE85250D6, 0     raw bin
   |         |               | --json    |              OS syscalls)
   |         |               +-----------+
   |         |
   |         +-------------------------------+
   v                                         v
FLWC v1/v2 Bytecode (.flowc)       Static W^X Linux x86-64 ELF64
   |                                  (PT_LOAD R E + PT_LOAD R W,
   v                                   direct Linux syscalls,
bin/flow_debug                         conservative mark-sweep GC)
(info, disasm, VM runner,                    |
 interactive bt/locals debugger)             v
                                     bin/flow_pkg (FLPK v1)
                                     (pack, inspect, verify, unpack)
```

### Design Pillars

1. **Zero runtime dependencies:** Every binary in `bin/` is a static two-segment W^X Linux `x86_64` ELF64 executable (`ET_EXEC`, `EM_X86_64`) with no dynamic linker, no `DT_NEEDED`, and no external libc dependency.
2. **Self-hosted fixed point:** `bin/flowc` compiles its own merged source (`compiler_fc/flowc.flow`, `1,396,668` B) into a byte-identical binary (`1,148,531` B).
3. **Explicit capabilities & failure semantics:** Side effects flow through explicit standard-library modules (`io`, `fs`, `sys`, `debug`). Errors and absence are represented explicitly via `Option<T>` and `Result<T, E>` with `| propagate` or lazy fallbacks.
4. **Strict freestanding isolation:** Hardware intrinsics (`port.*`, `mmio.*`, `cpu.*`) exist exclusively inside `flow_freestanding`; hosted OS modules and syscalls are rejected at compile time.
5. **Deterministic outputs:** `.flowc` (`FLWC` v1/v2), formatted source (`flow_fmt`), and `.flowpkg` (`FLPK` v1) archives contain zero timestamps, canonical ordering, and FNV-1a64 integrity checksums.

---

## 2. Active Repository & Module Inventory

### 2.1 Self-Hosted Sources (`compiler_fc/`, total `58,019` lines)

| File | Lines | Size (B) | Responsibility |
|---|---:|---:|---|
| `compiler_fc/flow.flow` | 233 | 13,858 | Unified CLI dispatcher (`bin/flow`); resolves sibling binaries in `bin/` and routes `build`, `run`, `check`, `emit`, `fmt`, `test`, `debug`, `pkg`, `lsp`, `freestanding`, `version`. |
| `compiler_fc/flowc.flow` | 25,716 | 1,396,668 | Merged self-hosted compiler driver (`main.flow` + `native_x64.flow` generated via `scripts/gen-flowc.py`). Adds CLI orchestration (`build`, `run`, `check [--no-warnings]`, `emit`), `sys.now`, `sys.monotonic_ms` (syscall `228`), `sys.exit` (syscall `60`), `sys.cwd` (syscall `79`), `sys.env`, `sys.duration_*`, dead-helper stripping, Phase 9 anti-freeze budgets (`@turbo`, fuel, watchdog, memory quota), and native ELF64 + GC code generation. |
| `compiler_fc/main.flow` | 6,578 | 467,522 | Modular frontend core: lexer, indentation-aware parser, `@turbo` metadata marker (`"__flow_turbo__"`), recursive local multi-module loader (`use mod as alias`), type checker, enum exhaustiveness/duplicate-arm validator, and deterministic `FLWC v1`/`v2` bytecode emitter. |
| `compiler_fc/native_x64.flow` | 18,862 | 925,429 | Pure-FlowCode `.flowc` (`FLWC` v1/v2) → Linux `x86_64` ELF64 machine-code emitter: two-pass type propagation, SSE2 float/math helpers, UTF-8 `text`/`char`, `collections`, `fs` (`O_NOFOLLOW`), callback opcodes `32..=37`, conservative mark-sweep GC runtime emitter, Phase 8 Step 8.2 dead-helper stripping (133 `_rt_*` helpers), and Phase 9 batched fuel/watchdog/memory-quota stubs (`rt_budget_init`, `rt_fuel_slow`, `rt_quota_mmap`, `rt_quota_munmap`). |
| `compiler_fc/flow_fmt.flow` | 288 | 8,854 | Deterministic 4-space indentation formatter (`--check`, `--write`, `--stdout`), trailing-whitespace trimming, single final newline. |
| `compiler_fc/flow_test.flow` | 267 | 9,840 | Native test runner discovering `test_*.flow`, `*_test.flow`, `@test_*`, and `#[test]` functions (including files without `@main`); supports `--flowc` and `--json`. |
| `compiler_fc/flow_debug.flow` | 2,973 | 224,085 | `.flowc` v1/v2 inspector (`info`), disassembler (`disasm`), standalone stack VM (`run`), and interactive/JSON debugger (`debug`: breakpoints, `step`, `next`, `out`, `continue`, `bt`, `locals`). |
| `compiler_fc/flow_lsp.flow` | 1,419 | 60,438 | Zero-dependency JSON-RPC 2.0 Language Server over stdio (`Content-Length` framing): `initialize`, `didOpen`, `didChange` diagnostics, `documentSymbol`, `hover`, `definition`, `completion`, `formatting`, `didClose`, `shutdown`/`exit`. |
| `compiler_fc/flow_pkg.flow` | 956 | 33,419 | Deterministic `FLPK` v2 packager (`pack`, `inspect`, `verify`, `unpack`) with embedded FIPS 180-4 SHA-256, crypto-agile signature slot, legacy v1 compat, default-deny `.flowc` caps, and path-traversal guards. |
| `compiler_fc/flow_freestanding.flow` | 727 | 35,984 | Freestanding `@no_std` / `@kernel` compiler emitting Multiboot2 + PVH (`XEN_ELFNOTE_PHYS32_ENTRY = 18`) ELF64 (header `0xE85250D6`, 32→64-bit trampoline, 5-layer selftests), UEFI PE32+ (`--uefi`, `EFI_APPLICATION`, `0x60000020`), and raw `--flat` binaries with zero OS syscalls. |

### 2.2 Prebuilt Release Toolchain (`bin/`, total `1,524,069` B)

| Binary | Size (B) | SHA-256 |
|---|---:|---|
| `bin/flow` | 16,864 | `8afeba72ebba4a78306ef6964678576c75fee05c9cf25be4ac7e36bcdc2c5320` |
| `bin/flowc` | 1,148,531 | `0a8a50866eea626b407cec454dd1dce91b96ac80011b4f43ffa15e75a7ed8820` |
| `bin/flow_fmt` | 17,227 | `9c1a91ff8c708f0356b98e3d61413076552335c79a328933744d8eaae268c405` |
| `bin/flow_test` | 25,147 | `e6e3926febaacf114d0e71bb4faf0d83918cf5e8ad0e9fe7054acec016568a9e` |
| `bin/flow_debug` | 138,159 | `2f7eb833e50a65a68a7f3c517d3ec09fec57c46d6a5fbdaf3273448fec8dbe6c` |
| `bin/flow_lsp` | 60,837 | `0e10ca801f13148055fe570514756a39d65b2b917205b5d0d1465d86190329b0` |
| `bin/flow_pkg` | 53,016 | `1f4557c578f95886c09c8ae5ad467b85d0311bdd693d0e1915ffc24471080b8a` |
| `bin/flow_freestanding` | 64,288 | `9122ba0b663351a3ad5e6d833d70188eb40cf4320857e205409304ad4a450f56` |

Checksums are verified continuously against `bin/SHA256SUMS`.

### 2.3 Supporting Directories

| Directory | Role |
|---|---|
| `examples/` | Runnable validation programs: `phase1/` (11 files), `phase2/` (50 `.flow` files + `50-module-import-alias/`), `phase3/01-enum-match.flow`, `phase4/task_counter/` (Flowork OS app manifest, `.slint` schema, NDJSON `worker.flow` + `bridge.mjs`), `kernel/` (`boot.flow`, `io_probe.flow`), plus isolated `wasm/` (demo `index.html`) and `ffi-c/` interoperability experiments. |
| `scripts/` | `verify.sh` (12-gate toolchain suite), `conformance.py` (64-program + `141/141` Supported conformance matrix), `bench.sh` (5-workload native benchmark baseline), `fuzz_smoke.py` (220-case deterministic fuzz harness), `gen-flowc.py` (merges `main.flow` + `native_x64.flow` → `flowc.flow`), `measure-memory.sh` (Linux RSS helper), `push-github.sh`. |
| `doc/` | English user-facing specifications, `ROADMAP.md` (open items only), `DONE.md`, `RELEASE_MANIFEST.md`, `FEATURE_MATRIX.md` (221 entries), `TEST_RESULTS.md`, `FREESTANDING_SPEC.md`, `SELF_HOSTING.md`. |
| `skill/` | Agent and contributor execution playbook (`SKILL.md`, `RULES.md`, `HANDOFF.md`) separated from user-facing docs. |
| `editors/vscode/` | VS Code TextMate grammar, indentation rules, and commands invoking `bin/flow`. |
| `dashboard/` | Standalone local developer explorer web UI & Express backend bound to `127.0.0.1`. |
| `tools/upload/` | Auxiliary repository handoff and upload scripts. |
| `archive/` | Frozen historical bootstrap snapshot and legacy records (excluded from active build/runtime). |

---

## 3. Compilation Pipeline (Source → Artifact → Native ELF64)

1. **CLI Routing (`bin/flow`):** Parses subcommand, validates argument presence, and invokes the sibling tool inside `bin/`.
2. **Module Loading (`flowc`):** Resolves local `.flow` imports relative to the entry project directory, rewrites `use module as alias` references, rejects import cycles and private (`_`-prefixed) member references.
3. **Lexing & Parsing:** Converts UTF-8 source into positioned tokens with significant 4-space indentation blocks (`INDENT`/`DEDENT`), string interpolation segments (`$id`), struct/enum declarations, pipelines (`->`), and `#[test]` attributes.
4. **Static Checking & Diagnostics:** Validates symbol scopes, immutability, function/stdlib signatures, `#Enum`/`match` exhaustiveness and duplicate-arm absence, and emits non-fatal unused-result warnings (`--no-warnings` suppresses warnings only, never errors).
5. **Deterministic Bytecode Emission (`FLWC` v1/v2):** Emits `FLWC v1` for enum-free programs and `FLWC v2` (adds `enums` table and opcodes `39..41`) when enums are declared. All counts and tables are ordered deterministically with zero timestamps or host paths.
6. **Two-Pass Native Type Pre-Pass (`native_x64.flow`):** Runs two inference passes across `Call` and callback opcodes (`32..=37`) to populate `en_field_tys`, `st_field_tys`, `fn_ret_tys`, and `fn_param_tys` without altering the `.flowc` wire format.
7. **x86-64 Codegen & Linkless ELF64 Emission:** Emits machine code directly into a flat RX buffer, resolves packed `list<int>` fixups via bottom-up stable merge sort + dedup + linear merge (`O(P log P + N)`), attaches the conservative mark-sweep GC runtime helpers, and writes a two-segment static W^X ELF64 executable (`chmod 0755`).

---

## 4. `.flowc` (`FLWC` v1/v2) Binary Wire Format

All multi-byte integers are **little-endian**. Detailed contract: [doc/RUNTIME_ABI_V1.md](./doc/RUNTIME_ABI_V1.md).

- **Header (16 bytes):** `magic` (`"FLWC"`), `format_version` (`u16`: `1` or `2`), `abi_version` (`u16`: `1`), `capabilities` (`u32` bitmask `0..=6`), `entry` (`u32` function index).
- **Tables (canonical order):**
  1. `strings`: `u32 count`, UTF-8 byte-length-prefixed strings.
  2. `constants`: `u32 count`, tagged (`0=Unit`, `1=Int(i64)`, `2=Float(f64)`, `3=Bool(u8)`, `4=String`).
  3. `structs`: `u32 count`, `(name, field_names[])`.
  4. `enums` *(v2 only)*: `u32 count`, `(name, variants[(name, field_count)])`.
  5. `functions`: `u32 count`, `(name, param_count, local_count, local_names[], instructions[], spans[])`.
- **Trailer (8 bytes):** FNV-1a64 checksum (`offset=0xcbf29ce484222325`, `prime=0x0100000001b3`) over bytes `0..end-8` (accidental corruption detection only, not cryptographic authentication).
- **VM & Debugger Coverage (`bin/flow_debug`):** Executes `FLWC` v1/v2 including arithmetic/control flow, list/struct/enum (`5, 7, 39..41`), `Option`/`Result` (`23..30`), `Propagate` (`31`), `LoopEachInit`/`LoopEachNext` (`20..21`), `text.*`, `math.*`, and `collections.*`, plus interactive `backtrace` and `locals` inspection.

---

## 5. Native Linux x86-64 ELF64 ABI & Conservative GC

Detailed contract: [doc/NATIVE_ABI_V1.md](./doc/NATIVE_ABI_V1.md).

### 5.1 W^X Segment Layout

| Program Header | Flags | Virtual Address | Contents |
|---|---|---|---|
| `PT_LOAD #1` | `PF_R \| PF_X` | `0x40_0000` | ELF64 header (64 B) + 2 PHDRs (112 B) + machine code + immutable rodata/string descriptors. Never writable. |
| `PT_LOAD #2` | `PF_R \| PF_W` | `page_align_up(0x40_0000 + rx_size)` | Zero-initialized 320-byte `.bss` state (`p_filesz=0`). Never executable. |

### 5.2 Calling Convention & Uniform 64-bit Value Word

- Every FlowCode value occupies **8 bytes** (`rax` return, stack locals at `[rbp - (slot+1)*8]`, args pushed left-to-right).
- Internal `_rt_*` runtime helpers follow System V register arguments (`rdi`, `rsi`, `rdx`, `rcx`) returning in `rax`.
- Representations:
  - `unit` / `bool` / `int`: immediate 64-bit words (`0`, `0|1`, signed `i64`).
  - `float`: IEEE-754 `f64` bit pattern processed via SSE2 instructions.
  - `string`: pointer to 16-byte immutable descriptor `{ ptr: u64, len: u64 }`.
  - `list<T>` / `set<T>`: pointer to `{ data_ptr, len }` with `[cap, filled_len]` prefix right before `data_ptr` for O(1)-amortized immutable `add`.
  - `map<string, T>`: pointer to `{ entries_ptr, len }` storing sorted UTF-8 `[key_desc, val]` pairs (copy-on-write on `put`).
  - `Option<T>` / `Result<T, E>`: pointer to 16-byte `{ tag: 0|1, payload }`.
  - `#Struct`: pointer to `field_count * 8` bytes.
  - `#Enum`: pointer to `(1 + payload_count) * 8` bytes (`[0]=variant_idx`).

### 5.3 Conservative Mark-Sweep Reclaiming GC

- **`.bss` layout (320 B):** `cur_ptr`, `end_ptr`, `init_argc`, `init_argv`, `stack_top`, `alloc_head`, `gc_bytes`, `gc_threshold`, `min_addr`, `max_addr`, **12 segregated `free_buckets`** (`+80..+175`), collection stats (`+176..+199`), `init_envp` (`+256`), and Phase 9 resource-budget slots: `fuel_remaining` (`+264`), `mem_budget_bytes` (`+272`), `mem_used_bytes` (`+280`), `deadline_ns` (`+288`), and `fuel_batch_ctr` (`+296`).
- **Block header (16 B):** `[next_alloc, meta]` encoding 16-byte aligned size and flags (`MARK=1`, `LARGE=2`, `FREE=4`).
- **Root scanning & lookup:** scans conservative stack roots from current `rsp` to `stack_top` plus registers; sorts allocated block addresses iteratively (heapsort) for `O(log N)` binary-search interior-pointer identification; marks transitively using a non-recursive worklist stack.
- **Reclamation:** small dead blocks return to their segregated free list; dead **large blocks (`> 4096` B)** are unmapped immediately via Linux `sys_munmap`.
- **Verified memory behavior (`scripts/verify.sh` & `scripts/conformance.py`):**
  - `400k` small-object churn: `rc=0`, `maxrss_kb=12,692`
  - `256 KiB` large-object churn: `rc=0`, `maxrss_kb=12,304`

### 5.4 Hosted Linux Syscalls Used

`sys_read` (`0`), `sys_write` (`1`), `sys_close` (`3`), `sys_stat` (`4`), `sys_lstat` (`6`), `sys_mmap` (`9`), `sys_munmap` (`11`), `sys_rename` (`82`), `sys_mkdir` (`83`), `sys_rmdir` (`84`), `sys_unlink` (`87`), `sys_getdents64` (`217`), `sys_clock_gettime` (`228`), `sys_openat` (`257` with `O_NOFOLLOW` on writes), `sys_exit` (`60`).

---

## 6. Deterministic Packaging Architecture (`FLPK` v1, `bin/flow_pkg`)

- **Canonical format:** magic `"FLPK"`, version `1`, package name, semver version, entry path, capability bitmask, deterministic sorted relative file table, zero timestamps.
- **Integrity:** per-file FNV-1a64 checksums plus archive-level payload checksum verified on `inspect`, `verify`, and `unpack`. Any single-bit mutation is rejected immediately.
- **Safe extraction:** `unpack` rejects absolute paths, `..` traversal components, and malformed lengths before writing files.
- **Verified sample:** `examples/phase4/task_counter` → deterministic `2,715` B archive, byte-identical across repeated packs and `unpack` matches source directory exactly.

---

## 7. Freestanding Bare-Metal Architecture (`bin/flow_freestanding`)

Detailed contract: [doc/FREESTANDING_SPEC.md](./doc/FREESTANDING_SPEC.md).

- Activated strictly for `@no_std` / `@kernel_main` sources via `flow freestanding <entry.flow> <out> [--flat]`.
- Rejects hosted OS imports (`use fs`, etc.) and emits **zero Linux syscall instructions**.
- **Output formats:**
  - **Multiboot2 ELF64** (load `vaddr=0x100000`, header magic `0xE85250D6`, valid checksum, 32→64-bit long-mode trampoline). Sample `examples/kernel/boot.flow` emits `4,541` B writing `"FloworkOS\n"` to `COM1 (0x3F8)` and `"FloworkOS"` to VGA (`0xB8000`) before `cli; hlt`.
  - **Raw `--flat` binary:** emits flat executable load segment directly (`examples/kernel/io_probe.flow` → `4,497` B ELF64 / `401` B `--flat`).
- **Hardware intrinsics:** `port.in_u8`/`out_u8`, `mmio.read_u8`/`read_u32`/`write_u8`/`write_u32`, `cpu.cli`/`sti`/`invlpg`/`nop`/`pause`/`hlt`.

---

## 8. Capability & Security Boundaries

Detailed threat model: [doc/THREAT_MODEL_V1.md](./doc/THREAT_MODEL_V1.md).

- **Capability bits (`FLWC` header `0..=6`):** `0` filesystem (`fs.*`), `1` subprocess (`sys.run`), `2` stdin (`io.ask`), `3` stdout (`io.show`/`write`/`flush`), `4` stderr (`io.show_error`/`debug.print`), `5` clock (`sys.now`/`wait`), `6` CLI args (`sys.args`).
- **Implemented protections:** W^X ELF64 segments (zero `RWE`), `O_NOFOLLOW` leaf-symlink guard on writes, path-traversal checks on `fs` and `flow pkg unpack`, FNV-1a64 integrity validation on `.flowc` and `FLPK` v1, static type & exhaustiveness checks.
- **Explicit non-guarantees:** FlowCode v1 is **not** a hostile-code OS sandbox. Native binaries run with the invoking user's OS permissions; Ed25519 package signing, full default-deny capability gating across all binaries, coverage-guided fuzzing CI, and OS sandbox integration remain open in [doc/ROADMAP.md](./doc/ROADMAP.md).

---

## 9. Verification Architecture

| Command | Checks |
|---|---|
| `sh scripts/verify.sh` | **12 gates:** (1) `SHA256SUMS` 8/8, (2) W^X static ELF64 8/8, (3) fixed-point `flowc` rebuild byte-identical, (4) `flow` CLI subcommands, (5) Phase 1 `11/11`, (6) Phase 2 `51/51`, (7) Phase 3 enum/match, (8) GC `400k` RSS, (9) `flow fmt` + `flow test --json`, (10) `flow debug` parity + `flow lsp` stdio, (11) `flow freestanding` Multiboot2 + PVH + negative `@no_std`, (12) `flow pkg` `FLPK` v1 determinism/verify/unpack/tamper rejection. |
| `python3 scripts/conformance.py` | **Full conformance:** 64 examples (`RC_STDOUT_OK=64`), `flow_debug` VM parity (15 lines + 6 extra suites + interactive `bt`/`locals`), `flow_lsp` stdio, freestanding ELF64/`--flat`, `flow_pkg` determinism, `GC_LARGE_256K`, and `141/141` Supported features in `doc/FEATURE_MATRIX.md`. |

---

## 10. Architecture Maintenance Rule

Update this document in the same change whenever a binary, compiler module, wire format, calling convention, GC structure, syscall, capability boundary, or verification gate is added, modified, or removed. Remove obsolete descriptions immediately so `ARCHITECT.md` always reflects the exact state of the active repository.
