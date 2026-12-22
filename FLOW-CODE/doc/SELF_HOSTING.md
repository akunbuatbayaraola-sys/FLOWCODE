# FlowCode Self-Hosting & Fixed-Point Verification Guide

> **Status:** FlowCode is **self-hosted native x86-64** with 8 static W^X ELF64 binaries persisted in `FLOW-CODE/bin/` (total `1,560,686` B). `bin/flowc` compiles its own source (`compiler_fc/flowc.flow`) to a byte-identical fixed point (`1,084,772` B, SHA-256 `e09c63e08335e447989cfd3032d1a9bd34e71d79f432649ab6ad91159250c2c4`).

## 1. Self-Hosted Toolchain (`FLOW-CODE/bin/`)

| Binary | Size (bytes) | SHA-256 | Role |
|---|---:|---|---|
| `flow` | `39,859` | `09604f852fae7d295402ba119600c5ff057bc227eca22f1f52eb4f2e92f2e699` | Unified CLI driver |
| `flowc` | `1,084,772` | `e09c63e08335e447989cfd3032d1a9bd34e71d79f432649ab6ad91159250c2c4` | Self-hosted compiler + ELF64 emitter + mark-sweep GC |
| `flow_fmt` | `40,962` | `59b09e6988428dbb4fead7181df8dc866b310a4f821deb0606fb1e7c119fe1e2` | Deterministic formatter |
| `flow_test` | `42,612` | `18e1acf3ddab226b822b9ff88217810cb01e5b7b430f71cfea62fc30d9e4094d` | Native test runner (`#[test]` + `--json`) |
| `flow_debug` | `159,457` | `85ade14f3739ea098a38d1f50f97dceada5fca6644447a283d89140acb3529e1` | Bytecode inspector, disassembler, VM, debugger |
| `flow_lsp` | `80,910` | `cfbe4fadc947fee3bcec3e407c9e04ef67ef507280d48de2a72afc58d152c9bf` | JSON-RPC 2.0 LSP server over stdio |
| `flow_pkg` | `58,907` | `9563231ae9272caea1d1d1bb906dce341c6ffec651e5c5568ebc117c1461713c` | Deterministic `FLPK` v1 packager |
| `flow_freestanding` | `53,207` | `b0dab367169fe259c053905e9806db7b30c6f6e06229fed6e57e44168206e597` | `@no_std` Multiboot2 ELF64 / `--flat` kernel compiler |

## 2. Tagged-Union `enum` + Exhaustive `match`

FlowCode's self-hosted pipeline supports tagged-union enums with positional payloads and exhaustive `match`:

```flow
#Token
    Int value:int
    Text value:string
    Eof

tok -> match
    Int v ->
        v -> io.show
    Text s ->
        s -> io.show
    Eof ->
        "eof" -> io.show
```

- Enum-free programs emit `FLWC v1`; programs declaring enums emit `FLWC v2` (`enums` table + opcodes `39`/`40`/`41`).
- Exhaustiveness and duplicate-arm rejection are enforced statically.

## 3. Rebuilding `flowc` to a Fixed Point

From `FLOW-CODE/`:

```sh
./bin/flowc build compiler_fc/flowc.flow -o /tmp/flowc_new1 --native
/tmp/flowc_new1 build compiler_fc/flowc.flow -o /tmp/flowc_new2 --native
cmp /tmp/flowc_new1 /tmp/flowc_new2 && sha256sum /tmp/flowc_new2
```

When regenerating `compiler_fc/flowc.flow` from `compiler_fc/main.flow` + `compiler_fc/native_x64.flow`, run `python3 scripts/gen-flowc.py` before performing the fixed-point rebuild above, then update `bin/SHA256SUMS` and run both verification suites:

```sh
sh scripts/verify.sh
python3 scripts/conformance.py
```

## 4. Integrity & Verification Practices

- Verify ELF headers are static W^X (`LOAD R E` + `LOAD RW`, no `RWE`, no dynamic section) via `readelf -lW -dW`.
- Always verify `bin/SHA256SUMS` before executing releases.
- Run rebuilds under a clean minimal environment (`env -i PATH=/usr/bin:/bin`).
- Keep historical bootstrap artifacts isolated in `FLOW-CODE/archive/` outside the active build path.

## 5. Next Milestones

All completed self-hosting milestones are archived in [DONE.md](./DONE.md). Remaining work (the 83 open inventory entries plus Phase 4, 5, 6, and 7D) is tracked exclusively in [ROADMAP.md](./ROADMAP.md).
