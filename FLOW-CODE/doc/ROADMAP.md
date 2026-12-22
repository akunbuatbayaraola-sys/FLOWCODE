# FlowCode Roadmap (Open Work Only)

This document lists **only open `[ ]` items**. Completed milestones — including the self-hosted native toolchain (`flow`, `flowc`, `flow_fmt`, `flow_test`, `flow_debug`, `flow_lsp`, `flow_pkg`, `flow_freestanding`), conservative mark-sweep GC, Wave 10 hardening, Phase 4.4 & 5.8 Slint headless rendering (`slint-viewer 1.19.1`), Phase 9.5/9.6, Phase 10 IP Shield core, Batch B1 (closing all 5 `PARTIAL` entries), Batch B3 (file handles & `Path`), Batch B4a (`const`, `alias`, `fmt.write`/`fmt.format`, `comptime.*`), and **158 `Supported` inventory entries** — live in **[DONE.md](./DONE.md)**.

- Verification & memory log: **[TEST_RESULTS.md](./TEST_RESULTS.md)**
- Canonical 221-entry matrix: **[FEATURE_MATRIX.md](./FEATURE_MATRIX.md)**
- System architecture: **[ARCHITECT.md](../ARCHITECT.md)**
- Contributor/agent workflow: **[skill/SKILL.md](../skill/SKILL.md)**

> **Checkbox rule:** only mark an item complete and move it to [DONE.md](./DONE.md) once implementation, documentation, and acceptance verification genuinely pass.

---

## Primary Priorities

1. **Close the 63 remaining inventory entries** (`0 PARTIAL` + `63 DEFERRED`) according to language, runtime, and OS priorities.
2. **Complete open items in Phases 5, 6, 7D, and 8** (Phases 4, 9, and 10 are complete and archived in [DONE.md](./DONE.md)).
3. **Advance Phase 8 (Native Backend Optimization)** to push runtime throughput, stack efficiency, and low-pause allocation toward top-tier systems performance while keeping binaries tiny and compile times fast.

---

## Phase 5 — Production Security, Hardening & Flowork OS Distribution (Execution Blueprint)

**Locked v1 defaults:** Linux `x86_64` initial distribution target · strict **default-deny** capability mask (`caps = 0` grants no fs/proc/env/net/ui privileges) · **crypto-agile `FLPK` signature block** (`alg_id` + `version` + variable `sig_len` trailing block, keeping unsigned v1 archives backward-compatible) · security digests = **256-bit cryptographic hash** (`SHA-256` or `BLAKE3`; `FNV-1a64` stays non-security corruption check only) · symmetric data encryption = **256-bit** (`ChaCha20-Poly1305` / `AES-256-GCM`) · **never** hand-roll unverified PQC math in `compiler_fc`.

**Target files:** `compiler_fc/main.flow` (`@cap_bit` L76, `@compile_source` L1349), `compiler_fc/native_x64.flow`, `compiler_fc/flow_pkg.flow` (`@cmd_pack` L281, `@load_and_verify` L429), `doc/FFI_ABI_V1.md`, `doc/THREAT_MODEL_V1.md`, `examples/phase4/task_counter/`.

- [ ] **Step 5.2 (residual) — Aggregate multi-task memory limits (`native_x64.flow`, `doc/THREAT_MODEL_V1.md`):** add aggregate cross-task memory limits once multi-task concurrency (Batch B7) lands *(relative `openat2(RESOLVE_BENEATH)`, **full `FLOW_CONFINE_ABS=1` across all `fs.*` helpers** via shared `rt_path_confined` in Wave 21, opt-in per-task memory quotas, and synced `THREAT_MODEL_V1.md` live in [DONE.md](./DONE.md); keep `64 MiB` cap opt-in since `flowc` self-hosting peaks near `~481 MiB` RSS)*.

## Phase 6 — WebAssembly, C FFI & Portability (Execution Blueprint)

**Locked v1 defaults:** Primary web target = **browser WebAssembly** first (server backend remains native Linux `x86_64`) · Unavailable OS/host APIs return structured error code `ERR_UNSUPPORTED_CAP` (`-101` in C FFI ABI v1, `Result.Err("unsupported_capability:<name>")` in FlowCode).

**Target files:** `doc/FFI_ABI_V1.md`, `doc/ffi-c/flowcode_ffi.h`, `examples/ffi-c/flow_math.c`, `examples/ffi-c/flow_math.h`, `examples/ffi-c/run.sh`, `examples/wasm/run.mjs`, `examples/wasm/README.md`.

- [ ] **Step 6.5 — Conditional GPU/distributed evaluation:** do **not** implement GPU/distributed backends until a concrete device target and measurable benchmark fixture are committed to the repo.

## Phase 7D — Flowork OS Bare-Metal Kernel Foundation (Execution Blueprint)

**Locked v1 defaults:** Primary first-boot format = **Multiboot2 ELF64** at `0x100000` (already emitted by `compiler_fc/flow_freestanding.flow`), followed by UEFI PE32+ as Step 7D.3 · Zero Linux syscalls (`0x0F 0x05` forbidden) · First boot asserts exact ASCII `"FloworkOS"` on `COM1 (0x3F8)` and VGA (`0xB8000`).

**Target files:** `compiler_fc/flow_freestanding.flow` (`@build_multiboot2_segment` L201, `@build_multiboot2_elf64` L274, `@compile_kernel_body` L346, `@main` L509), `examples/kernel/boot.flow`, `examples/kernel/io_probe.flow`, `doc/FREESTANDING_SPEC.md`.

- [ ] **Step 7D.1 (residual) — Runtime `@packed` structs in compiler IR (`main.flow`, `native_x64.flow`):** first-class fixed-width types and `@packed` field codegen inside general hosted FlowCode programs *(freestanding verifier lives in [DONE.md](./DONE.md))*.
- [ ] **Step 7D.2 (residual) — Kernel hardware intrinsics (`flow_freestanding.flow`):** typed pointer arithmetic, dynamic register-passed `lidt`/`iretq`, full ring-3 preemption, and bare-metal hardware drivers *(Waves 19–21 added 23 `nasm`-verified intrinsics: `cpu.mfence`/`lfence`/`sfence`/`wbinvd`/`cr0_read`/`cr0_write`/`cr2_read`/`cr4_read`/`cr4_write`/`lgdt`/`lidt`/`sgdt`/`sidt`/`int3`/`iretq`, `port.in/out_u16/u32`, `mmio.read/write_u16/u64` in [DONE.md](./DONE.md))*.

## Phase 8 — Native Backend Optimization & Performance Parity (Execution Blueprint)

Goal: preserve FlowCode's **tiny static binaries**, **fast cold startup**, and **fast compilation** while closing the CPU throughput and latency gap against optimizing ahead-of-time systems compilers.

**Target files:** `compiler_fc/main.flow` (`@compile_source` L1349), `compiler_fc/native_x64.flow` (`@emit_rt_gc_alloc` L10155, `@compile_flowc_to_elf64_with_source` L10263), `scripts/gen-flowc.py`, `doc/TEST_RESULTS.md`.

- [ ] **Step 8.3 (residual) — Loop-invariant hoisting & full SSA IR (`native_x64.flow`):** loop-invariant code motion and full SSA IR *(Waves 13–15, 20, & 22 peephole, in-place RMW `add/sub qword [rbp+disp32]`, constant folding, `ConstInt+Neg`, self-assign elimination, `StoreLocal+LoadLocal` fusion, compact `push imm8/imm32`, safe DCE, `Jump(ip+1)` skip, intra-block integer constant propagation, and `r12` LoopCount register caching live in [DONE.md](./DONE.md))*.
- [ ] **Step 8.4 (residual) — General linear-scan register allocator (`native_x64.flow`):** replace stack-slot-heavy local access (`[rbp - ...]`) across general locals with System V register assignment (`rbx`, `r12–r15` callee-saved + scratch pool) to remove hot-loop memory traffic; preserve GC conservative root scanning invariants *(Wave 22 added `r12` register-cached counter for clean top-level non-nested `LoopCount` pairs, cutting `int_sum` `30.23 → 17.98 ms` and shrinking every benchmark binary `-51 B`; full general linear-scan regalloc remains open)*.
- [ ] **Step 8.5 — Small-function inlining (`main.flow` / `native_x64.flow`):** inline non-recursive user/stdlib functions below a fixed IR cost threshold (default `<= 16` instructions) while preserving exact error line semantics.
- [ ] **Step 8.6 — Escape analysis, unboxed structs & contiguous flat/SoA layouts (`main.flow` / `native_x64.flow`):** keep non-escaping local structs on the stack/registers instead of heap-boxing pointers, store numeric collections as contiguous flat arrays (avoid fragmented pointer-chasing nodes), and support SoA field layout for hot batch scans *(baseline evidence in [TEST_RESULTS.md](./TEST_RESULTS.md): contiguous array beat shuffled pointer list by **`223.98×`**, SoA beat `64 B` AoS hot-field scan by **`6.49×`**)*.
- [ ] **Step 8.7 — Opt-in arena / region allocator (`native_x64.flow`):** add explicit scoped region allocation (bump-pointer reset on scope exit) for hot loops, UI frame builds, and kernel paths so latency-critical code runs with zero tracing-GC pauses.
- [ ] **Step 8.8 — Measured SIMD / auto-vectorization (`native_x64.flow`):** evaluate SSE2/AVX loop vectorization for contiguous unboxed numeric arrays **only** after Steps 8.3–8.6 pass benchmarks; keep only changes with verified median speedup in [TEST_RESULTS.md](./TEST_RESULTS.md).

---

## Locked Cross-Cutting Defaults (No Re-Debate Required)

| Topic | Reference | Locked v1 Choice |
|---|---|---|
| Primary bare-metal boot target | Phase 7D | **Multiboot2 ELF64** at `0x100000` first; UEFI PE32+ follows as Step 7D.3 |
| Initial target triple & distribution | Phase 5 | **Linux `x86_64`** only for initial Flowork OS release; ARM64/Windows deferred to Phase 6 audit |
| Primary web target | Phase 6 | **Browser WebAssembly** first; unavailable OS APIs return `ERR_UNSUPPORTED_CAP` (`-101`) |
| Language expansion order v2+ | `#016–019`, `#025`, `#106–107`, `#111–112` | (1) Tuples/pairs → (2) lazy iterators → (3) closures → (4) user generics/traits & methods |
| Concurrency & networking | `#162–173`, `#182–184` | Message-passing worker lanes (aligned with Phase 9) before shared-memory locks; capability-gated sockets with mandatory timeouts |
| Anti-freeze budget policy | Phase 9 | **Hybrid** (`auto-stop` exit `98` background/untrusted, pause hook UI); `10_000_000` steps batched per `1024`; `64 MiB` task arena; `@turbo` opt-in |
| Hybrid execution & memory layout | Phases 8 & 9 | Monolithic default for small/stateful/locked work; lock-free worker lanes (`<= cpu_cores`) for independent heavy CPU & I/O; contiguous flat arrays / SoA over pointer chasing |
| IP Shield release defaults | Phase 10 | `--release` strips only; `--shield` enables ARX string encryption, `SplitMix64` polymorphism, Fisher-Yates `@shield` micro-VM, self-hash exit `97`, watermark, `.flowi` stubs (anti-clone only — **not** data encryption) |
| Quantum & supercomputer readiness | Phase 5 | Crypto-agile `alg_id` + variable `sig_len`; **SHA-256/BLAKE3** for security digests; **256-bit** symmetric + **Argon2id**; Hybrid **Ed25519 + ML-DSA/SLH-DSA** & **X25519 + ML-KEM** via audited C FFI + NIST KAT vectors |

---

## Gate Checklist Before Closing Any Item

- [ ] **Never assume or fabricate:** verify every symbol, line number, hash, and test output by actually running the command (`scripts/verify.sh`, `scripts/conformance.py`, `readelf`, `cmp`, `qemu-system-x86_64`).
- [ ] For every `PARTIAL` or `DEFERRED` entry opened for implementation: lock syntax/API, types and errors, capabilities, runnable example under `examples/`, and positive/negative tests; update `doc/FEATURE_MATRIX.md` in the same commit/turn.
- [ ] For every compiler change in `compiler_fc/main.flow` or `compiler_fc/native_x64.flow`: regenerate `compiler_fc/flowc.flow` via `python3 scripts/gen-flowc.py`, run double fixed-point rebuild (`cmp /tmp/flowc_new1 /tmp/flowc_new2`), and update `bin/SHA256SUMS` + `doc/RELEASE_MANIFEST.md`.
- [ ] For every measurable feature or optimization: compare equivalent workloads (identical output verified before timing) and record median/mean and environment in [TEST_RESULTS.md](./TEST_RESULTS.md).
- [ ] Before closing any milestone: confirm `env -i PATH=/usr/bin:/bin sh scripts/verify.sh` (`12/12` PASS) and `python3 scripts/conformance.py` (`FLOWCODE_CONFORMANCE=PASS`).

---

## 63 Remaining Inventory Entries (`0 PARTIAL` · `63 DEFERRED`)

Paired 1:1 with the **158 completed entries** in [DONE.md](./DONE.md) (`158 + 63 = 221` unique sequential IDs, synchronized with [FEATURE_MATRIX.md](./FEATURE_MATRIX.md)).

### Mandatory Execution Order & File Mapping (Prevent Wrong Assumptions)

Do **not** implement entries out of dependency order. Always follow these 5 remaining cohesive batches, implementing in `compiler_fc/main.flow` + `compiler_fc/native_x64.flow` (then `python3 scripts/gen-flowc.py` + double rebuild) and updating `doc/FEATURE_MATRIX.md` + `scripts/conformance.py`:

| Batch | Entry IDs | Target Area | Implementation Prerequisite |
|---|---|---|---|
| **B4 — Language Core v2+** | `005`, `016`, `017`, `019`, `020`, `023`, `025`, `043` | Statics, methods/traits, modules, closures, pattern `is` *(B4a `004`, `018`, `034`, `045–047` completed in Wave 25)* | Tuples/methods/traits before closures; keep v1 `.flowc` backward-compatible |
| **B5 — Collections & Iterators** | `106`, `107`, `111`, `112` | `enumerate`, `zip`, `peek`, `collect` | Depends on **B4** tuple/pair & iterator cursor contract |
| **B6 — Memory, Traits & Attrs** | `091`, `101`, `131`, `148`, `152–160`, `191–195`, `197`, `199`, `202`, `203` | Refs/borrows, `Drop`, `Rc`/`Arc`, operators, target/ABI attributes | Keep Safe Core GC intact unless explicit ownership mode is locked |
| **B7 — Concurrency & Networking** | `162–173`, `182–184` | Threads/channels/sync + TCP/UDP sockets | Align scheduler & cancellation with **Phase 9** worker lanes & timeouts |
| **B8 — FFI, Raw & Fatal Recovery** | `026–030`, `211–220` | `async`, FFI syntax, C strings, raw pointers (`unsafe`/kernel), `catch_fatal` | Keep raw memory strictly outside Safe Core (confined to `@kernel`/`unsafe`) |

- [ ] `DEFERRED` 005 — Declare global variables with fixed static memory address (deferred: fixed-address ABI and cross-target lifetime conflict with portable runtime values)
- [ ] `DEFERRED` 016 — Implement methods or behavior contracts on custom types (deferred: no method lookup/receiver or impl coherence semantics)
- [ ] `DEFERRED` 017 — Define shared behavior contracts (deferred: trait/interface identity, bounds, and dispatch model unspecified)
- [ ] `DEFERRED` 019 — Express generic type bounds cleanly (deferred: v1 supports built-in generics only; user generic declarations/bounds unspecified)
- [ ] `DEFERRED` 020 — Declare inline modules (deferred: v1 modules are file-based via `use`; inline module trees/visibility unspecified)
- [ ] `DEFERRED` 023 — Qualify root, parent, or current module paths (deferred: flat file-based module imports without module-tree qualifiers)
- [ ] `DEFERRED` 025 — Force anonymous functions (closures) to capture outer bindings by move (deferred: function values, capture, and ownership semantics absent)
- [ ] `DEFERRED` 026 — Take references inside pattern matching (deferred: pattern ref-binding contract unavailable)
- [ ] `DEFERRED` 027 — Permit unchecked low-level memory operations (deferred: raw memory is excluded from safe core)
- [ ] `DEFERRED` 028 — Define and await asynchronous functions (deferred: scheduler/future/cancellation semantics absent)
- [ ] `DEFERRED` 029 — Call foreign language code via FFI (e.g., C) (deferred: FFI ABI and host capability boundary not yet exposed in language syntax)
- [ ] `DEFERRED` 030 — Mark behavior objects for dynamic dispatch (deferred: trait-object/dynamic dispatch model absent)
- [ ] `DEFERRED` 043 — Test whether a value matches a pattern returning `bool` (deferred: depends on pattern grammar and pattern equality rules)
- [ ] `DEFERRED` 091 — Take immutable or mutable references to values (deferred: runtime lacks reference types and lifetime tracking)
- [ ] `DEFERRED` 101 — Borrow, mutably borrow, or move collection elements (deferred: borrow checker, move rules, and borrow lifetimes unspecified)
- [ ] `DEFERRED` 106 — Enumerate elements with index pairs `(0, a), (1, b), ...` (deferred: no tuple/pair type in v1)
- [ ] `DEFERRED` 107 — Zip two iterators pairwise (deferred: no tuple/pair type and unequal-length policy unspecified)
- [ ] `DEFERRED` 111 — Peek the next iterator element without consuming it (deferred: no first-class iterator value or cursor contract)
- [ ] `DEFERRED` 112 — Collect an iterator into a collection (list, string, map, etc.) (deferred: no first-class lazy iterator pipeline)
- [ ] `DEFERRED` 131 — Borrow the payload inside `Option`/`Result` (deferred pending reference/borrow model)
- [ ] `DEFERRED` 148 — Explicit deep-clone API (deferred: value semantics already preserve immutability; observable deep-clone API unnecessary)
- [ ] `DEFERRED` 152 — Explicitly drop a value early (deferred: memory is managed by the FlowCode runtime GC without source-level deterministic drop)
- [ ] `DEFERRED` 153 — Swap two variables in memory (deferred: dual mutable-binding/reference mutation API unspecified)
- [ ] `DEFERRED` 154 — Replace a variable's value and return the previous value (deferred: atomic replace contract and mutable references absent)
- [ ] `DEFERRED` 156 — Query a type's size in bytes (deferred: runtime/heap layout is not frozen or portable)
- [ ] `DEFERRED` 157 — Explicit heap allocation handle (deferred: allocation is a runtime implementation detail)
- [ ] `DEFERRED` 158 — Single-thread reference counting API (`Rc`) (deferred as public API)
- [ ] `DEFERRED` 159 — Atomic multi-thread reference counting API (`Arc`) (deferred: no cross-thread ownership model)
- [ ] `DEFERRED` 160 — Runtime-checked interior mutability (deferred: no shared mutable-reference semantics)
- [ ] `DEFERRED` 162 — Spawn a new thread returning a handle (deferred: ownership, result, cancellation, and shutdown contracts absent)
- [ ] `DEFERRED` 163 — Join a thread and retrieve its result (deferred: lifecycle prerequisites pending)
- [ ] `DEFERRED` 164 — Sleep the current thread (deferred: scheduler prerequisites pending)
- [ ] `DEFERRED` 165 — Query available CPU core count (deferred: capability prerequisites pending)
- [ ] `DEFERRED` 166 — Mutual exclusion lock (`Mutex`) (deferred: ownership/poisoning contract pending)
- [ ] `DEFERRED` 167 — Reader-writer lock (`RwLock`) (deferred: ownership/reentrancy contract pending)
- [ ] `DEFERRED` 168 — Inter-thread channel (deferred: backpressure/cancellation contract pending)
- [ ] `DEFERRED` 169 — Lock-free atomic operations (deferred: memory-ordering contract pending)
- [ ] `DEFERRED` 170 — Thread-safe write-once global cell (deferred: init/failure contract pending)
- [ ] `DEFERRED` 171 — Thread-safe lazy global initialization (deferred: cycle/failure contract pending)
- [ ] `DEFERRED` 172 — Thread barrier synchronization (deferred: barrier lifecycle contract pending)
- [ ] `DEFERRED` 173 — Condition variable signaling (deferred: lost-wakeup/cancellation contract pending)
- [ ] `DEFERRED` 182 — Create a TCP server listener (deferred: socket/capability/resource contract pending)
- [ ] `DEFERRED` 183 — Create a TCP client connection (deferred: timeout/address/policy contract pending)
- [ ] `DEFERRED` 184 — UDP socket communication (deferred: loss/retry/socket contract pending)
- [ ] `DEFERRED` 191 — Custom destructor on scope exit (`Drop`) (deferred: ownership/drop-order contract absent)
- [ ] `DEFERRED` 192 — Overload dereference behavior (deferred: no smart-pointer/reference types)
- [ ] `DEFERRED` 193 — Cross-thread sendability marker trait (deferred: no thread execution model)
- [ ] `DEFERRED` 194 — Cross-thread shared-reference marker trait (deferred: no concurrency/shared-ref model)
- [ ] `DEFERRED` 195 — Operator overloading for `+`, `-`, `*`, `/`, and `[]` (deferred: operator resolution/coherence contract absent)
- [ ] `DEFERRED` 197 — Conditional compilation by OS/architecture (deferred: target predicate and cache-key contract absent)
- [ ] `DEFERRED` 199 — Inline optimization hint attribute (deferred: backend optimization hint contract absent)
- [ ] `DEFERRED` 202 — C-compatible struct layout attribute (deferred: foreign ABI/alignment/padding contract absent)
- [ ] `DEFERRED` 203 — Unmangled exported symbol name attribute (deferred: foreign ABI/symbol naming contract absent)
- [ ] `DEFERRED` 211 — Null-terminated C string type (deferred: FFI ABI not yet exposed)
- [ ] `DEFERRED` 212 — Native OS string type for non-UTF-8 paths (deferred: `fs` APIs accept UTF-8)
- [ ] `DEFERRED` 213 — C ABI primitive scalar types (deferred: C ABI types not exposed in FlowCode syntax)
- [ ] `DEFERRED` 214 — Create null raw pointer (deferred: raw pointers disallowed in safe core)
- [ ] `DEFERRED` 215 — Read/write raw memory addresses (deferred: raw memory disallowed in safe core)
- [ ] `DEFERRED` 216 — `memmove` / `memcpy` equivalents (deferred: raw memory disallowed in safe core)
- [ ] `DEFERRED` 217 — Raw bit reinterpretation (`transmute`) (deferred: excluded from safe core)
- [ ] `DEFERRED` 218 — Memory pinning primitive (deferred: async foundation absent)
- [ ] `DEFERRED` 219 — Catch fatal runtime errors without terminating process (deferred: no `catch_fatal` runner contract)
- [ ] `DEFERRED` 220 — Customize default fatal error handler/format (deferred: diagnostics handler not customizable)
