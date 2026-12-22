# FlowCode `--freestanding` Mode Specification (Phase 7D)

> **Status:** **IMPLEMENTED & QEMU-VERIFIED (`compiler_fc/flow_freestanding.flow` + `examples/kernel/`).** Emits Multiboot2 ELF64 (`0x100000`, header `0xE85250D6`, checksum `0x17ADAF12`, 32→64-bit long-mode trampoline, zero Linux syscalls), flat binaries (`--flat`), and UEFI PE32+ images (`--uefi`), and rejects hosted OS imports/`syscall`. Verified live under `qemu-system-x86_64 7.2.22` (Multiboot2+PVH `kcap_test.flow` → `FloworkOS`, `IDT_OK`, `PMM_OK`, `PAGING_OK`, `SCHED_OK`, `KCAP_OK`, `KERNEL_L5_OK`) and `OVMF 2022.11` (`uefi_hello.flow` → `FloworkOS` on `COM1`).

## 1. Strict Separation from Safe Core

Applications, user-space drivers, filesystems, and shells continue to run under **FlowCode Safe Core** (no raw pointers, no ambient syscalls, explicit capability modules). Freestanding hardware access is **opt-in only** and strictly isolated:

- Activated solely via `bin/flow freestanding <kernel.flow> <out> [--flat|--uefi]` (backed by `bin/flow_freestanding`).
- Default builds (`flow build`, `flow build --native`) reject all freestanding directives at parse/check time.
- In freestanding mode:
  - **No OS syscalls** (`0x0F 0x05` is forbidden and verified absent).
  - **No automatic heap/bump arena** unless the kernel initializes physical memory.
  - **No implicit runtime traps relying on `stderr`** — execution ends via `cli; hlt`.

## 2. Fixed-Width Types & Deterministic Layout

- Freestanding `@packed` struct verifier computes exact field offsets and validates `assert_size` / `assert_offset` statically (`examples/kernel/packed_check.flow`).
- General hosted FlowCode IR `@packed` structs and fixed-width scalar types remain tracked as **Step 7D.1 (residual)**.

## 3. Isolated Hardware Primitives (`@no_std` + `@kernel`)

Implemented and `nasm 2.16.01`-verified in `compiler_fc/flow_freestanding.flow`:

- **Port I/O:** `port.in_u8`, `port.in_u16`, `port.in_u32`, `port.out_u8` (byte or string literal), `port.out_u16`, `port.out_u32`.
- **Volatile MMIO:** `mmio.read_u8`, `mmio.read_u16`, `mmio.read_u32`, `mmio.read_u64`, `mmio.write_u8`, `mmio.write_u16`, `mmio.write_u32`, `mmio.write_u64`, `mmio.write_vga`.
- **x86-64 control, barrier & cache intrinsics:** `cpu.cli`, `cpu.sti`, `cpu.nop`, `cpu.pause`, `cpu.hlt`, `cpu.ret`, `cpu.rdtsc`, `cpu.cpuid`, `cpu.cr2_read`, `cpu.cr3_read`, `cpu.cr3_write`, `cpu.cr4_read`, `cpu.lgdt <addr>`, `cpu.lidt <addr>`, `cpu.iretq`, `cpu.mfence`, `cpu.lfence`, `cpu.sfence`, `cpu.wbinvd`, `cpu.swapgs`, `cpu.sysretq`, `cpu.rdmsr <id>`, `cpu.wrmsr <id>`, `cpu.invlpg <addr>`.
- **Dynamic register-passed & checked pointer intrinsics (Wave 26):** `cpu.lgdt_reg`, `cpu.lidt_reg`, `cpu.sgdt_reg`, `cpu.sidt_reg`, `cpu.invlpg_reg` (all 16 GPRs incl. `r12`/`rsp` SIB and `r13`/`rbp` disp8), `cpu.rdmsr_reg`, `cpu.wrmsr_reg`, `cpu.iretq_frame`, and bounds/overflow-checked `ptr.add_checked` (traps with `ud2` on multiply overflow, out-of-bounds index, or address wrap).
- **Self-test kernel subsystems (L1–L5):** `idt.selftest`, `pmm.selftest`, `paging.selftest`, `sched.selftest`, `kcap.selftest`.

Residual work (**Step 7D.2**): full ring-3 preemption and bare-metal hardware drivers.

## 4. Bare-Metal Output Formats

| Target | Flag | Entry / Notes |
|---|---|---|
| Multiboot2 ELF64 | default | `0x100000`, 32→64-bit trampoline, QEMU `-kernel` / GRUB2 |
| Flat binary | `--flat` | Raw Multiboot2 segment loaded at `0x100000` |
| UEFI PE32+ | `--uefi` | `efi_main(image_handle, system_table)`, verified under QEMU + OVMF |

## 5. Verification Commands

```sh
export PATH="$HOME/.local/bin:$PATH"
./FLOW-CODE/bin/flow freestanding FLOW-CODE/examples/kernel/kcap_test.flow /tmp/kcap.elf
qemu-system-x86_64 -kernel /tmp/kcap.elf -nographic -serial stdio -no-reboot -monitor none

./FLOW-CODE/bin/flow freestanding FLOW-CODE/examples/kernel/hw_intrinsics_test.flow /tmp/hw.bin --flat
objdump -D -b binary -m i386:x86-64 -M intel /tmp/hw.bin
```
