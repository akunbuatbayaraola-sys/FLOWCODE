---
name: flowcode-roadmap
description: Step-by-step engineering skill for completing the FlowCode self-hosted language, toolchain, packaging, GUI, security, portability, and bare-metal kernel roadmap. Read this before modifying compiler_fc/, bin/, or doc/ROADMAP.md.
---

# FlowCode Roadmap Execution Skill

Use this guide whenever continuing development on **FlowCode** — the self-hosted native x86-64 programming language for Flowork OS.

## 1. Where to Start (Mandatory Reading Order)

Read these files in order before making any code change:

1. `doc/REQUIREMENT.md` — **MANDATORY FIRST STEP:** verify every required tool, firmware image (including `qemu-system-x86_64`, **OVMF**, `nasm`, `gcc`, `node`, `rustc`/`cargo` + `wasm32-unknown-unknown`), and install anything missing **before** editing code or running roadmap checks.
2. `skill/RULES.md` — engineering, honesty, verification, and documentation-sync rules.
3. `skill/HANDOFF.md` — current verified 8-binary toolchain state and exact SHA-256 baseline.
4. `ARCHITECT.md` — subsystem map, `compiler_fc/` module sizes, `.flowc` format, x86-64 ABI, GC layout, and `FLPK` v2 format.
5. `doc/ROADMAP.md` — **open `[ ]` items only** (single source of truth for remaining work).
6. `doc/FEATURE_MATRIX.md` — canonical 221-entry inventory (`142` Supported, `6` Partial, `73` Deferred).
7. `doc/TEST_RESULTS.md` — latest verified test and memory-usage baseline.

## 2. Tools & Applications to Prepare (Mandatory Gate)

> **STOP if any required tool is missing:** follow **[`doc/REQUIREMENT.md`](../doc/REQUIREMENT.md)** to run the health check and install **all** core and development/verification dependencies (`qemu-system-x86_64`, **EDK2 OVMF**, `nasm`, `gcc`, `node`/`npm`, `rustc`/`cargo` + `wasm32-unknown-unknown`, `binutils`, `python3`, `coreutils`) **before** starting development on FlowCode.
>
> **STRICT RULE — New Dependencies:** If your work adds or upgrades **any** library, package, SDK, component, tool, firmware image, or compiler target, you **MUST** record it in `doc/REQUIREMENT.md` (version, install steps, and health check) in the **exact same change**. Undocumented dependencies fail QC.

| Group | Required Tool(s) | Purpose |
|---|---|---|
| **Core Toolchain & Verification** | Linux `x86_64`, POSIX `sh`/`coreutils`, `binutils` (`readelf`, `objdump`), `python3` | Executes static W^X ELF64 binaries, runs `scripts/verify.sh`, `conformance.py`, `fuzz_smoke.py`, `gen-flowc.py`. |
| **Phase 6 (WASM & C FFI)** | `node` v22+, `npm`, `gcc` (`-std=c11`, ASan/UBSan), `rustc`/`cargo` + `wasm32-unknown-unknown` | Builds `flowcode_wasm.wasm`, tests C FFI ABI v1 header & Rust host harness, runs `bridge.mjs`. |
| **Phase 7D (Bare-Metal & UEFI)** | `qemu-system-x86_64` `7.2+`, **EDK2 `OVMF`** (`$HOME/.local/share/OVMF/`), `nasm` | Live boots Multiboot2 + PVH kernels (L1–L5) and `--uefi` PE32+ images; assembles x86-64 stubs. |
| **Phase 4 / 5 (Optional / Next)** | Slint SDK (Phase 4.4), `libFuzzer`/`AFL++`/`valgrind` (extended Phase 5.3), audited Ed25519/PQC C lib + NIST KAT (Phase 5.4/5.7) | Install when starting those specific milestones (details in `doc/REQUIREMENT.md`). |

## 3. Exact Execution Order for the Roadmap

Follow this priority sequence unless the project owner overrides it:

1. **Close the 5 `PARTIAL` inventory entries first** (fastest high-value wins):
   - `#011` — loop-result `stop` value (define syntax, typing, and nested-loop semantics before implementing).
   - `#033` — string interpolation beyond `$identifier` (general expressions, escaping rules, and format specifiers).
   - `#151` — generic/collection default values beyond primitive `Option`/`Result` defaults.
   - `#155` — take/reset binding semantics beyond primitive `Option`/`Result` defaults.
   - `#177` — `sys.run` opt-in argv hardening (caller cancellation, resource limits, sandbox integration).
2. **Work through the 78 `DEFERRED` entries by cohesive batch:**
   - System / process / environment (`#175`, `#176`, `#178`, `#179`, `#181`) — smallest additive surface in `compiler_fc/flowc.flow` and `native_x64.flow`.
   - File handles & `Path` (`#139–141`, `#144`) — lock deterministic close/lifetime contract first.
   - Language core v2+ (`#004`, `#005`, `#016–020`, `#023`, `#025`, `#034`, `#043`, `#045–047`).
   - Collections & lazy iterators (`#106`, `#107`, `#111`, `#112`).
   - Ownership / memory / attributes (`#091`, `#101`, `#131`, `#148`, `#152–160`, `#191–195`, `#197`, `#199`, `#202`, `#203`).
   - Concurrency & networking (`#162–173`, `#182–184`).
   - FFI / OS strings / raw memory / fatal recovery (`#026–030`, `#211–220`).
3. **Phase 4 — Native Slint GUI & Flowork OS Apps:** live bidirectional event bridge, error/diagnostic surfacing, clean shutdown.
4. **Phase 5 — Production Security & Distribution (Steps 5.1–5.8):** default-deny capabilities, crypto-agile `FLPK` signing (Ed25519 → Hybrid ML-DSA/SLH-DSA), SHA-256/BLAKE3 security digests, 256-bit symmetric / Argon2id / Hybrid ML-KEM policy, audited C FFI + NIST KAT vectors, `@const_time` + zeroize, fuzzing CI, OS sandboxing, `THREAT_MODEL_V1.md` sync.
5. **Phase 6 — Portability & WebAssembly:** consistent non-OS capability error contract, WASM target decision & build, C FFI ASan/Valgrind tests, multi-OS/arch evaluation.
6. **Phase 7D — Flowork OS Bare-Metal Kernel:** live QEMU boot of `examples/kernel/boot.flow`, fixed-width/packed types, UEFI PE32+ output, GDT/IDT → bitmap page allocator → paging → scheduler → capability syscalls.
7. **Phase 8 — Native Backend Optimization (Execution Blueprint, Steps 8.1–8.9):** benchmark baseline (`scripts/bench.sh`), dead-helper stripping, SSA IR + peephole, linear-scan regalloc, inlining, escape analysis, opt-in arenas, measured SIMD, rebuild profiling.
8. **Phase 9 — Anti-Freeze & Resource Budgets (Execution Blueprint, Steps 9.1–9.7):** defaults locked (`Hybrid` exit `98`, `max_steps = 10_000_000` batched per `1024` back-edges, `64 MiB` task arena cap, `@turbo` opt-in). Execute directly in `compiler_fc/main.flow` & `native_x64.flow`.
9. **Phase 10 — Selective IP Shield & Anti-Clone (Execution Blueprint, Steps 10.1–10.8, `doc/IP_SHIELD_SPEC.md`):** defaults locked (`--release` strips only, `--shield` enables full ARX string encryption, `SplitMix64` polymorphism, Fisher-Yates `@shield` micro-VM, `LOAD R E` self-hash exit `97`, watermark, and `.flowi` stubs). Execute directly without reopening design debate.

## 4. Known Compiler Quirks & Rebuild Workflow

Keep these hard-won facts in mind when editing `compiler_fc/*.flow`:

- **`compiler_fc/flowc.flow` is `1,311,454` B (`23,898` lines):** always compile it with `bin/flowc` (or `bin/flow`).
- **Merging `flowc.flow`:** when you change `compiler_fc/main.flow` or `compiler_fc/native_x64.flow`, regenerate `compiler_fc/flowc.flow` via `python3 scripts/gen-flowc.py` first, then run a fixed-point rebuild:
  ```sh
  ./bin/flowc build compiler_fc/flowc.flow -o /tmp/flowc_new1 --native
  /tmp/flowc_new1 build compiler_fc/flowc.flow -o /tmp/flowc_new2 --native
  cmp /tmp/flowc_new1 /tmp/flowc_new2 && sha256sum /tmp/flowc_new2
  ```
- **Stdlib quirks in `native_x64.flow`:**
  - `text.bytes_to_string` is not supported — use an `@ascii_table` lookup helper (see `compiler_fc/flow_pkg.flow` or `flow_debug.flow`).
  - `collections.add alen + 1` fails — compute the intermediate local first (e.g. `alen + 1 -> next_len`), then pass `next_len`.
  - Unwrap `fs.exists` explicitly with `| false`.
  - Avoid compound comparisons inside `and`/`or` expressions; split into sequential `if` guards or intermediate `bool` bindings.
- **Rebuilding any standalone tool (`flow`, `flow_fmt`, `flow_test`, `flow_debug`, `flow_lsp`, `flow_pkg`, `flow_freestanding`):**
  ```sh
  ./bin/flowc build compiler_fc/<tool>.flow -o bin/<tool> --native
  ```
  Then regenerate `bin/SHA256SUMS`:
  ```sh
  sha256sum bin/flow bin/flowc bin/flow_fmt bin/flow_test bin/flow_debug bin/flow_lsp bin/flow_pkg bin/flow_freestanding > bin/SHA256SUMS
  ```

## 5. Mandatory Verification Before Closing Any Item

Always run all three suites under a clean minimal environment after binary or compiler changes:

```sh
env -i PATH=/usr/bin:/bin sh scripts/verify.sh
python3 scripts/conformance.py
python3 scripts/fuzz_smoke.py
```

Required gates:
- `verify.sh`: **`12/12` PASS** (including `SHA256SUMS 8/8`, `W^X 8/8`, fixed-point `flowc`, Phase 1 `11/11`, Phase 2 `53/53`, Phase 3, GC `400k` RSS, `flow fmt` + `flow test --json`, `flow debug` + `flow lsp`, `flow freestanding`, and `flow pkg`).
- `conformance.py`: **`FLOWCODE_CONFORMANCE=PASS`** (`65/65` examples, `142/142`+ Supported features).
- `fuzz_smoke.py`: **`FUZZ_SMOKE total=220 crashes=0 FUZZ_SMOKE=PASS`**.

## 6. Documentation Sync Checklist

Every completed task MUST keep these files synchronized:

1. Move verified `[x]` items out of `doc/ROADMAP.md` and into `doc/DONE.md` (`ROADMAP.md` stays open-only).
2. Update the exact row(s) in `doc/FEATURE_MATRIX.md` with honest status and real test evidence.
3. Append exact command, date, sizes, SHA-256 sums, and pass/fail outcomes to `doc/TEST_RESULTS.md`.
4. Update `doc/RELEASE_MANIFEST.md` and `bin/SHA256SUMS` whenever any binary in `bin/` changes.
5. Update `ARCHITECT.md` whenever a subsystem, module, wire format, calling convention, GC structure, syscall, or verification gate changes.
6. **Update `doc/REQUIREMENT.md` (mandatory, no exceptions)** in the same change whenever adding, replacing, or upgrading **any** library, package, component, SDK, tool, firmware image, target triple, or dependency (including exact version, root/non-root install steps, and Section 1 health check).
7. Keep **all active files in `doc/` in English** and **free of legacy/other-language framing** — FlowCode stands on its own.
