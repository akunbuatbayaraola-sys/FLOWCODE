# FlowCode Release Binary Manifest

Active self-hosted Linux `x86_64` toolchain persisted in `FLOW-CODE/bin/` (**8 static W^X ELF64 binaries**, total **`1,625,945` B** — Wave 28 completing Batch B4b `#016`/`#017`/`#020`/`#023`/`#043` plus Wave 27 `packed.is_packed` bool fix; `163/221 SUPPORTED`, `0 PARTIAL`, `58 DEFERRED`).

Verified on **`2026-12-22`** via:
- `env -i PATH=/usr/bin:/bin sh FLOW-CODE/scripts/verify.sh` → **`12/12` PASS**
- `python3 FLOW-CODE/scripts/conformance.py` → **`FLOWCODE_CONFORMANCE=PASS`** (`74/74` examples, `ANTI_FREEZE_BUDGET=OK`, `WAVE10_HARDENING=OK`, `WAVE22_BATCH1=OK`, `WAVE23_BATCH3=OK`, `WAVE25_BATCH4A=OK`, `WAVE28_BATCH4B=OK`, `163/163` Supported features)
- `python3 FLOW-CODE/scripts/fuzz_smoke.py` → **`FUZZ_SMOKE total=220 crashes=0 FUZZ_SMOKE=PASS`**
- `FLOW-CODE/examples/phase2/63-wave28-batch4b.flow` → `mod=42:21:3:4`, `impl=8:32`, `trait=42:25`, `matches=true:false:true:true:true:false:true:true`, `WAVE28_OK` (`7,679` B, native + `flow_debug run` VM parity) + `w28_modpaths/main.flow` (`4,953` B → `modpaths=50`) + `8/8` negative compile-time rejections
- `FLOW-CODE/examples/phase2/62-wave27-escape-packed.flow` → `stack_sum=501500`, `gc_tag=t_499:124750`, `esc_sum=42`, `packed=20:4:12:4:true:false`, `WAVE27_OK` (`7,003` B) + `5/5` negative `@packed` compile-time rejections + `struct_scan` `48.01 → 7.01 ms` (`6.85×` faster)
- `FLOW-CODE/examples/phase2/61-wave26-arena-inline.flow` → `arena_new=true:1`, `alloc=16:40:16`, `reset=true:0:true`, `errs=true:true:true:true:true:true`, `sum=25150`, `pos=true:false`, `neg=-7`, `WAVE26_OK` (`9,103` B) + `FLOW_MAX_MEM_MB=1` quota exit `99` + overflow trap exit `1`
- `FLOW-CODE/examples/phase2/60-batch4a-comptime-fmt.flow` → exact stdout (`BATCH4A_OK`) + bytecode fold check + `12/12` negative tests rejected
- `FLOW-CODE/examples/phase2/59-batch3-file-handles.flow` → exact stdout (`144`, `141l`, `141c`, `140`, `139`) + `../escape`, `FLOW_CONFINE_ABS=1`, and auto-flush on `_start` / `sys.exit`
- `FLOW-CODE/examples/phase2/58-batch1-complete.flow` → exact stdout (`011`, `033`, `151`, `155`, `177`) + `5/5` negative tests rejected
- `FLOW-CODE/examples/security/confine_abs_all_test.flow` → **`ALL_CONFINE_ABS_FS_CHECKS=PASS`** (27/27)
- Live QEMU `7.2.22` Multiboot2+PVH (`kcap_test.flow` `6,032` B → `KERNEL_L5_OK`) & EDK2 OVMF UEFI (`uefi_hello.flow` `1,024` B → `FloworkOS`)

## Active Binaries (`bin/SHA256SUMS`)

| Binary | Size (B) | SHA-256 | Role |
|---|---:|---|---|
| `flow` | 16,864 | `8afeba72ebba4a78306ef6964678576c75fee05c9cf25be4ac7e36bcdc2c5320` | Unified CLI (`build`, `run`, `check`, `emit`, `fmt`, `test`, `debug`, `pkg`, `lsp`, `freestanding`, `version`) |
| `flowc` | 1,240,429 | `cca83f85b50f2545180bfd3de0262d84ef0f9ce17bcc9030f25ad734ead89486` | Self-hosted compiler, `.flowc` v1/v2 emitter, x86-64 ELF64 codegen with dead-helper stripping, Phase 8.3 peephole/in-place RMW `add/sub`/constant-folding/DCE/cprop, `r12` LoopCount caching, Wave 26 Step 8.5 peephole-fused leaf inlining, Wave 26 Step 8.7 opt-in `mem.arena_*` allocator (`rt_arena_blob` `857` B), Wave 27 Step 8.6 escape analysis & stack-unboxed structs, Wave 27 Step 7D.1 hosted `@packed` validation & `packed.*` compile-time queries (`pk_ckind=3` bool fix in W28), **Wave 28 Batch B4b (`impl`, `trait`, inline `mod`, qualified `self::`/`super::`/`crate::` module paths, `matches` predicate)**, Batch B1/B3/B4a, `openat2(RESOLVE_BENEATH)` + full `FLOW_CONFINE_ABS=1`, `sys.env` overlay, Phase 9 fuel/watchdog/quota + `@turbo`, `@const_time`, Phase 10 IP Shield, conservative mark-sweep GC |
| `flow_fmt` | 17,227 | `9c1a91ff8c708f0356b98e3d61413076552335c79a328933744d8eaae268c405` | Deterministic 4-space formatter (`--check`, `--write`, `--stdout`) |
| `flow_test` | 25,147 | `e6e3926febaacf114d0e71bb4faf0d83918cf5e8ad0e9fe7054acec016568a9e` | Native test runner (`--flowc`, `--json`, `#[test]` / `@test_*` discovery) |
| `flow_debug` | 146,241 | `651fd35c5d4455e439b63ab67f81179a046b517407b3b293010bab81f41e872a` | Bytecode inspector, disassembler, VM runner, interactive debugger, `--symbol-map`, and `symbolicate` |
| `flow_lsp` | 60,837 | `0e10ca801f13148055fe570514756a39d65b2b917205b5d0d1465d86190329b0` | Zero-dependency JSON-RPC 2.0 Language Server over stdio |
| `flow_pkg` | 50,471 | `7125dd709db455a67ac623582ccaa88d88470f567d031647b1d6d5ba9b0cc163` | Deterministic `FLPK` v2 packager (SHA-256 + crypto-agile sig slot diagnostics + legacy v1 compat + default-deny caps + `--interface-only`) |
| `flow_freestanding` | 68,729 | `51d1f0a5b62df95eab4979d09d420f537d08caae92c2c43072742afab7b55ddb` | `@no_std` / `@kernel` Multiboot2 + PVH ELF64, UEFI PE32+ (`--uefi`), & `--flat` compiler (`@packed struct`, `idt`/`pmm`/`paging`/`sched`/`kcap`, 32 Waves 19–21 & 26 intrinsics incl. dynamic `lgdt_reg`/`lidt_reg`/`sgdt_reg`/`sidt_reg`/`invlpg_reg`/`rdmsr_reg`/`wrmsr_reg`/`iretq_frame` & checked `ptr.add_checked`, 0 OS syscalls) |

## Verification Gate Summary (`scripts/verify.sh`)

- `[1/12]` `sha256sum -c bin/SHA256SUMS`: `8/8 OK`
- `[2/12]` Static W^X ELF64 header check (`readelf -lW -dW`): `8/8 OK` (no `RWE`, no dynamic section)
- `[3/12]` Fixed-point self-hosting rebuild (`flowc build compiler_fc/flowc.flow --native`): byte-identical (`1,240,429` B)
- `[4/12]` Unified `flow` CLI subcommands: `OK`
- `[5/12]` Phase 1 compile+run sweep: `11/11 OK`
- `[6/12]` Phase 2 compile+run sweep: `62/62 OK`
- `[7/12]` Phase 3 enum/match (`01-enum-match.flow`): `OK` (`out=27`)
- `[8/12]` Conservative Mark-Sweep GC (`400k` small churn): `rc=0`, `maxrss_kb=13060`
- `[9/12]` `flow fmt --check` (`11/11`) + `flow test --json`: `OK`
- `[10/12]` `flow debug` VM parity + `flow lsp` JSON-RPC stdio: `OK`
- `[11/12]` `flow freestanding` Multiboot2 + PVH ELF64 (`4,541` B `boot.flow`, `4,736` B / `640` B flat `hw_intrinsics_test.flow`, `6,032` B `kcap_test.flow`, `KERNEL_L5_OK`) + UEFI PE32+ (`1,024` B `uefi_hello.efi`) + negative `@no_std` check: `OK`
- `[12/12]` `flow pkg` `FLPK` v2 deterministic pack/inspect/verify/unpack: `OK`

Note: `compiler_fc/flowc.flow` is `1,976,098` B (`226` compiler functions emitted by `gen-flowc.py`). Always rebuild it using `bin/flowc` (or `bin/flow`). Historical bootstrap records live separately in `archive/`.
