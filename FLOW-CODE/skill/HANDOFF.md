# FlowCode Contributor & Agent Handoff

Official handoff state for continuing **FlowCode**, the self-hosted native x86-64 programming language for Flowork OS.

## 1. Core Identity & Mission

FlowCode is an independent, self-hosted native language with 8 static W^X ELF64 binaries persisted in `bin/` (total `1,524,069` B — `+41,813` B / `+2.8%` after Phase 9 anti-freeze runtime budgets).

Current priorities tracked in `doc/ROADMAP.md`:
1. Complete the **79 remaining inventory entries** (`6 PARTIAL` + `73 DEFERRED`).
2. Close **Phase 4** (native Slint host window render), **Phase 5** (TOCTOU, Ed25519/PQC crypto-agile signing), and **Phase 6** (GPU/distributed conditional gate).
3. Advance **Phase 7D.1–7D.2** (fixed-width/`@packed` types, dynamic `lidt`/`cr3`/`iretq`/`syscall` intrinsics), **Phase 8.3–8.8** (SSA/peephole, linear-scan regalloc, inlining, escape analysis, arenas, measured SIMD), and **Phase 9.5–9.6** (UI/worker isolation, OS sandbox wrappers).

## 2. Current Verified Toolchain Baseline (`bin/`, total `1,524,069` B)

| Binary | Size (B) | SHA-256 | Role |
|---|---:|---|---|
| `flow` | 16,864 | `8afeba72ebba4a78306ef6964678576c75fee05c9cf25be4ac7e36bcdc2c5320` | Unified CLI driver (propagates exact exit codes via `sys.exit`) |
| `flowc` | 1,148,531 | `0a8a50866eea626b407cec454dd1dce91b96ac80011b4f43ffa15e75a7ed8820` | Self-hosted compiler, ELF64 W^X emitter with dead-helper stripping, Phase 9 anti-freeze fuel/watchdog/quota runtime & `@turbo` bypass, mark-sweep GC |
| `flow_fmt` | 17,227 | `9c1a91ff8c708f0356b98e3d61413076552335c79a328933744d8eaae268c405` | Deterministic 4-space formatter |
| `flow_test` | 25,147 | `e6e3926febaacf114d0e71bb4faf0d83918cf5e8ad0e9fe7054acec016568a9e` | Native test runner (`#[test]` / `@test_*`, `--json`) |
| `flow_debug` | 138,159 | `2f7eb833e50a65a68a7f3c517d3ec09fec57c46d6a5fbdaf3273448fec8dbe6c` | Bytecode inspector, disassembler, VM, interactive debugger |
| `flow_lsp` | 60,837 | `0e10ca801f13148055fe570514756a39d65b2b917205b5d0d1465d86190329b0` | JSON-RPC 2.0 stdio LSP server |
| `flow_pkg` | 53,016 | `1f4557c578f95886c09c8ae5ad467b85d0311bdd693d0e1915ffc24471080b8a` | Deterministic `FLPK` v2 packager (embedded SHA-256 + crypto-agile sig slot + legacy v1 compat + default-deny `.flowc` caps) |
| `flow_freestanding` | 64,288 | `9122ba0b663351a3ad5e6d833d70188eb40cf4320857e205409304ad4a450f56` | `@no_std` / `@kernel` Multiboot2 + PVH ELF64, UEFI PE32+ (`--uefi`), & `--flat` compiler (`idt`/`pmm`/`paging`/`sched`/`kcap`, extra CPU intrinsics) |

Latest verified suite results (`2026-12-21`):
- `sh scripts/verify.sh` → **`12/12` PASS** (Phase 2 `54/54`, GC `400k` `maxrss_kb=13292`, fixed-point byte-identical `1,148,531` B)
- `python3 scripts/conformance.py` → **`FLOWCODE_CONFORMANCE=PASS`** (`66/66` examples, `ANTI_FREEZE_BUDGET=OK`, `142/142` Supported, `GC_LARGE_256K` `maxrss_kb=13760`)
- `python3 scripts/fuzz_smoke.py` → **`FUZZ_SMOKE total=220 crashes=0 FUZZ_SMOKE=PASS`**

## 3. Repository Layout (`skill/` vs `doc/`)

- `skill/` — **Agent-only guides:** `SKILL.md`, `RULES.md`, `HANDOFF.md`.
- `doc/` — **User-facing English documentation:** `REQUIREMENT.md` (mandatory dev prerequisites & install steps), `README.md`, `ROADMAP.md`, `DONE.md`, `RELEASE_MANIFEST.md`, `TEST_RESULTS.md`, `FEATURE_MATRIX.md`, `FLOWCODE_V1_SPEC.md`, `RUNTIME_ABI_V1.md`, `NATIVE_ABI_V1.md`, `FFI_ABI_V1.md`, `PORTABILITY_MATRIX.md`, `FREESTANDING_SPEC.md`, `SELF_HOSTING.md`, `THREAT_MODEL_V1.md`.
- `archive/` — Frozen historical bootstrap records outside the active build path.

## 4. Non-Negotiable Constraints

- **Install prerequisites first:** before developing FlowCode or running roadmap QC, verify every tool in `doc/REQUIREMENT.md` (incl. `qemu-system-x86_64 7.2.22`, EDK2 **OVMF** `2022.11` at `$HOME/.local/share/OVMF/`, `nasm`, `gcc`, `node`, `rustc`/`cargo` + `wasm32-unknown-unknown`) and install any missing item.
- **Record every new dependency (mandatory):** whenever adding or upgrading **any** library, package, SDK, component, tool, firmware image, target triple, or external dependency, you **MUST** update `doc/REQUIREMENT.md` (exact version, install steps, and health check) in the **exact same change**. Undocumented dependencies fail QC.
- Always rebuild `compiler_fc/flowc.flow` with `bin/flowc` (or `bin/flow`).
- Always verify W^X ELF64 headers and regenerate `bin/SHA256SUMS` after rebuilding any binary.
- Never claim native ELF64 binaries are an OS sandbox for untrusted code.
- Never fabricate test results, hashes, or QEMU/OVMF boot evidence.
