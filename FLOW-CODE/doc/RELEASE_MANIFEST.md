# FlowCode Release Binary Manifest

Active self-hosted Linux `x86_64` toolchain persisted in `FLOW-CODE/bin/` (**8 static W^X ELF64 binaries**, total **`1,548,245` B** — Wave 25 completing Batch B4a `#004`, `#018`, `#034`, `#045`, `#046`, `#047` → `158/221 SUPPORTED`, `0 PARTIAL`, `63 DEFERRED`).

Verified on **`2026-12-22`** via:
- `env -i PATH=/usr/bin:/bin sh FLOW-CODE/scripts/verify.sh` → **`12/12` PASS**
- `python3 FLOW-CODE/scripts/conformance.py` → **`FLOWCODE_CONFORMANCE=PASS`** (`71/71` examples, `ANTI_FREEZE_BUDGET=OK`, `WAVE10_HARDENING=OK`, `WAVE22_BATCH1=OK`, `WAVE23_BATCH3=OK`, `WAVE25_BATCH4A=OK`, `158/158` Supported features)
- `python3 FLOW-CODE/scripts/fuzz_smoke.py` → **`FUZZ_SMOKE total=220 crashes=0 FUZZ_SMOKE=PASS`**
- `FLOW-CODE/examples/phase2/60-batch4a-comptime-fmt.flow` → exact stdout (`total=20`, `ratio=1.5`, `enabled=true`, `full=FC-B4A`, `joined=[FC-B4A]`, `env=dev`/`w25`, `banner=FlowCode B4a price=$100`, `fmt_buf=A=000a;B=FC-B4A`, `fmt_buf2=A=000a;B=FC-B4A;C=0014`, `wrote=14`, `read=[FC-B4A]:0014`, `BATCH4A_OK`) + bytecode fold check + `12/12` negative tests rejected
- `FLOW-CODE/examples/phase2/59-batch3-file-handles.flow` → exact stdout (`144`, `141l`, `141c`, `140`, `139`) + `../escape`, `FLOW_CONFINE_ABS=1`, and auto-flush on `_start` / `sys.exit`
- `FLOW-CODE/examples/phase2/58-batch1-complete.flow` → exact stdout (`011`, `033`, `151`, `155`, `177`) + `5/5` negative tests rejected
- `FLOW-CODE/examples/security/confine_abs_all_test.flow` → **`ALL_CONFINE_ABS_FS_CHECKS=PASS`** (27/27)
- Live QEMU `7.2.22` Multiboot2+PVH (`KERNEL_L5_OK`) & EDK2 OVMF `2022.11` UEFI (`FloworkOS` + clean return to BDS)

## Active Binaries (`bin/SHA256SUMS`)

| Binary | Size (B) | SHA-256 | Role |
|---|---:|---|---|
| `flow` | 16,864 | `8afeba72ebba4a78306ef6964678576c75fee05c9cf25be4ac7e36bcdc2c5320` | Unified CLI (`build`, `run`, `check`, `emit`, `fmt`, `test`, `debug`, `pkg`, `lsp`, `freestanding`, `version`) |
| `flowc` | 1,168,631 | `07c23eea0a3c96c966253c1da8f433809f946a0ac288b48fd327de76bea13ee8` | Self-hosted compiler, `.flowc` v1/v2 emitter, x86-64 ELF64 codegen with dead-helper stripping, Phase 8.3 peephole/in-place RMW `add/sub`/constant-folding/DCE/cprop & `r12` LoopCount caching, Batch B1 (`#011`, `#033`, `#151`, `#155`, `#177`), Batch B3 confined file handles/buffered I/O/`path_of` (`#139`, `#140`, `#141`, `#144`), Batch B4a (`#004` `const`, `#018` `alias`, `#034` `fmt.write`/`fmt.format`, `#045` `comptime.include_str`, `#046` `comptime.env`, `#047` comptime string concat), `openat2(RESOLVE_BENEATH)` + full `FLOW_CONFINE_ABS=1` (`rt_path_confined`), `sys.env` overlay, Phase 9 fuel/watchdog/quota + `@turbo`, **Phase 5.7 `@const_time`**, **complete Phase 10 IP Shield**, conservative mark-sweep GC |
| `flow_fmt` | 17,227 | `9c1a91ff8c708f0356b98e3d61413076552335c79a328933744d8eaae268c405` | Deterministic 4-space formatter (`--check`, `--write`, `--stdout`) |
| `flow_test` | 25,147 | `e6e3926febaacf114d0e71bb4faf0d83918cf5e8ad0e9fe7054acec016568a9e` | Native test runner (`--flowc`, `--json`, `#[test]` / `@test_*` discovery) |
| `flow_debug` | 146,241 | `651fd35c5d4455e439b63ab67f81179a046b517407b3b293010bab81f41e872a` | Bytecode inspector, disassembler, VM runner, interactive debugger, `--symbol-map`, and `symbolicate` |
| `flow_lsp` | 60,837 | `0e10ca801f13148055fe570514756a39d65b2b917205b5d0d1465d86190329b0` | Zero-dependency JSON-RPC 2.0 Language Server over stdio |
| `flow_pkg` | 50,471 | `7125dd709db455a67ac623582ccaa88d88470f567d031647b1d6d5ba9b0cc163` | Deterministic `FLPK` v2 packager (SHA-256 + crypto-agile sig slot diagnostics + legacy v1 compat + default-deny caps + `--interface-only`) |
| `flow_freestanding` | 62,827 | `cdd016dab4b186bb97afaaabee8dbf44fb5f03445f8650a88d3115bf3654a1e0` | `@no_std` / `@kernel` Multiboot2 + PVH ELF64, UEFI PE32+ (`--uefi`), & `--flat` compiler (`@packed struct`, `idt`/`pmm`/`paging`/`sched`/`kcap`, 23 Wave 19–21 intrinsics incl. `lgdt`/`lidt`/`sgdt`/`sidt`/`cr0`/`cr2`/`cr4`/`int3`/`iretq`, `mmio u16/u64`, `port u16/u32`, barriers, 0 OS syscalls) |

## Verification Gate Summary (`scripts/verify.sh`)

- `[1/12]` `sha256sum -c bin/SHA256SUMS`: `8/8 OK`
- `[2/12]` Static W^X ELF64 header check (`readelf -lW -dW`): `8/8 OK` (no `RWE`, no dynamic section)
- `[3/12]` Fixed-point self-hosting rebuild (`flowc build compiler_fc/flowc.flow --native`): byte-identical (`1,168,631` B)
- `[4/12]` Unified `flow` CLI subcommands: `OK`
- `[5/12]` Phase 1 compile+run sweep: `11/11 OK`
- `[6/12]` Phase 2 compile+run sweep: `59/59 OK`
- `[7/12]` Phase 3 enum/match (`01-enum-match.flow`): `OK` (`out=27`)
- `[8/12]` Conservative Mark-Sweep GC (`400k` small churn): `rc=0`, `maxrss_kb=14248`
- `[9/12]` `flow fmt --check` (`11/11`) + `flow test --json`: `OK`
- `[10/12]` `flow debug` VM parity + `flow lsp` JSON-RPC stdio: `OK`
- `[11/12]` `flow freestanding` Multiboot2 + PVH ELF64 (`4,541` B `boot.flow`, `4,598` B / `502` B flat `hw_intrinsics_test.flow`, `6,032` B `kcap_test.flow`, `KERNEL_L5_OK`) + UEFI PE32+ (`1,024` B `uefi_hello.efi`) + negative `@no_std` check: `OK`
- `[12/12]` `flow pkg` `FLPK` v2 deterministic pack/inspect/verify/unpack: `OK`

Note: `compiler_fc/flowc.flow` is `1,828,297` B (`217` compiler functions emitted by `gen-flowc.py`). Always rebuild it using `bin/flowc` (or `bin/flow`). Historical bootstrap records live separately in `archive/`.
