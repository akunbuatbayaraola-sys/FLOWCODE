# AGENTS.md — Writing & Running FlowCode

Instructions for AI coding assistants helping a user **install, build, test, and write applications in FlowCode**.

> *Working on the FlowCode compiler itself or completing the roadmap?* Read [`doc/REQUIREMENT.md`](./doc/REQUIREMENT.md) **first** (mandatory prerequisite check & install, including QEMU, OVMF, `nasm`, `gcc`, `node`, and `rustc`/`cargo`), then [`skill/SKILL.md`](./skill/SKILL.md). **Strict rule:** if you ever add or upgrade **any** library, package, SDK, component, tool, firmware image, or dependency, you **MUST** document it in [`doc/REQUIREMENT.md`](./doc/REQUIREMENT.md) (version, install steps, and health check) in the **same change**.

## 1. Quick Setup & Installation Check

For **running/writing FlowCode apps**, FlowCode ships as a self-contained **Linux `x86_64`** static W^X ELF64 toolchain in `bin/`. For **developing FlowCode itself**, install all tools listed in [`doc/REQUIREMENT.md`](./doc/REQUIREMENT.md) first.

```sh
# 1. Verify the prebuilt toolchain checksums
sha256sum -c bin/SHA256SUMS

# 2. Ensure executable permissions (if cloned on a filesystem that strips mode bits)
chmod +x bin/flow bin/flowc bin/flow_fmt bin/flow_test bin/flow_debug bin/flow_lsp bin/flow_pkg bin/flow_freestanding

# 3. Verify CLI availability
./bin/flow version

# 4. Optional: expose `flow` globally for this shell session
export PATH="$(pwd)/bin:$PATH"
```

## 2. Daily CLI Commands

| Task | Command |
|---|---|
| Run a `.flow` program | `./bin/flow run app.flow` |
| Run with CLI args (after `--`) | `./bin/flow run app.flow -- arg1 --flag` |
| Type-check (errors + warnings) | `./bin/flow check app.flow` |
| Type-check (errors only) | `./bin/flow check app.flow --no-warnings` |
| Compile native static ELF64 binary | `./bin/flow build app.flow -o ./app --native` |
| Emit `.flowc` bytecode artifact | `./bin/flow emit app.flow ./app.flowc` |
| Format source (`--check` / `--write`) | `./bin/flow fmt app.flow --write` |
| Run tests (JSON output) | `./bin/flow test app.flow --json` |
| Inspect / disassemble / debug `.flowc` | `./bin/flow debug info app.flowc` / `disasm` / `run` / `debug` |
| Start JSON-RPC 2.0 LSP server (stdio) | `./bin/flow lsp` |
| Pack deterministic `.flowpkg` (`FLPK` v2) | `./bin/flow pkg pack ./my_app -o app.flowpkg --name my_app --version 0.1.0 --entry flowapp.toml --caps 1` |
| Verify / inspect / unpack package | `./bin/flow pkg verify app.flowpkg` / `inspect` / `unpack` |
| Compile bare-metal / UEFI kernel (`@no_std`) | `./bin/flow freestanding boot.flow kernel.elf` (or add `--flat` / `--uefi`) |

## 3. FlowCode Language Cheat Sheet (Write Idiomatic Code)

FlowCode uses **significant 4-space indentation**, left-to-right **pipelines (`->`)**, explicit imports, and immutable-by-default bindings.

### Program Entry, Functions & Pipelines

```flow
use io

@greet name:string
    "Hello, $name!" -> io.show

@main
    "FlowCode" -> greet
```

### Structs & Lists

```flow
use collections
use io

#Task
    title:string
    done:bool

@main
    Task "Ship v1" true -> t
    t.title -> io.show
    [1, 2, 3] -> items
    items -> collections.add 4 -> updated
    updated -> collections.count -> io.show
```

### Tagged-Union Enums & Exhaustive `match`

```flow
use io

#Status
    Ok value:int
    Empty

@describe s:#Status
    s -> match
        Ok v ->
            v -> back
        Empty ->
            0 -> back

@main
    Status.Ok 27 -> s
    s -> describe -> io.show
```

### Loops & Branching

Mutable bindings are declared with `set`. Conditionals use `yes ->` / `no ->`.

```flow
use io

@main
    0 -> set count
    loop count < 3
        count + 1 -> count
        count -> io.show
    count == 3
        yes ->
            "ok" -> io.show
        no ->
            "unexpected" -> io.show
```

### `Option`, `Result` & Explicit Error Propagation

```flow
use collections
use io
use option

@find_item items:list<int> target:int
    items -> collections.find target | propagate
    items -> collections.find target -> back

@main
    [10, 20] -> find_item 20 -> option.unwrap -> io.show
```

### Unit Tests (`#[test]`)

```flow
use debug

#[test]
@addition_works
    1 + 1 == 2 -> debug.assert
```

Run with `./bin/flow test my_test.flow --json`.

### Local Modules

```flow
use helpers as h
```

Public items from `helpers.flow` are accessed via `h.member`. Names starting with `_` are private.

## 4. Standard Library Modules

Import only what you use: `io`, `fs`, `text`, `char`, `math`, `convert`, `collections`, `option`, `result`, `sys`, `debug`.

- **`io`:** `io.show`, `io.write`, `io.show_error`, `io.flush`, `io.ask`
- **`fs`:** `fs.read`, `fs.read_bytes`, `fs.write`, `fs.write_bytes`, `fs.exists`, `fs.is_file`, `fs.is_dir`, `fs.metadata`, `fs.read_dir`, `fs.create_dir_all`, `fs.remove`, `fs.rename`, `fs.copy`, `fs.remove_dir_all`, `fs.join`, `fs.parent`, `fs.file_name`, `fs.extension`
- **`text`:** `byte_length`, `is_empty`, `append`, `insert`, `remove`, `remove_last`, `clear`, `replace`, `starts_with`, `ends_with`, `contains`, `find`, `trim`, `split`, `join`, `upper`, `lower`, `bytes`, `last`
- **`collections`:** `list_new`, `add`, `at`, `last`, `remove_last`, `count`, `clear`, `extend`, `flatten`, `contains`, `reverse`, `take`, `skip`, `sort`, `find`, `index_of`, `sum`, `product`, `min`, `max`, `any`, `all`, `map_new`, `put`, `get`, `get_or`, `contains_key`, `keys`, `values`
- **`math`:** checked/saturating/wrapping arithmetic, `pow`, `sqrt`, `sin`, `clamp`, `is_finite`, `bit_xor`, `bit_and`, `shr_u`
- **`sys`:** `sys.args`, `sys.env` (read-only), `sys.cwd`, `sys.now`, `sys.monotonic_ms`, `sys.duration_ms`/`s`/`min`/`hr`, `sys.exit`, `sys.target_os`
- **`debug`:** `debug.assert`, `debug.format`, `debug.print`, `debug.fail`, `debug.todo`, `debug.unimplemented`, `debug.unreachable`

Full feature availability: [`doc/FEATURE_MATRIX.md`](./doc/FEATURE_MATRIX.md) (`142` Supported · `6` Partial · `73` Deferred).

## 5. Rules & Pitfalls to Avoid

- **Always use 4 spaces per indentation block.** Run `./bin/flow fmt app.flow --check` to verify formatting.
- **String interpolation supports `$identifier` only** (not arbitrary `$a + b` expressions). Compute values into a local binding first.
- **Do not use unimplemented features** (traits, closures, async/await, raw pointers, TCP/UDP sockets, `text.bytes_to_string`). Check [`doc/FEATURE_MATRIX.md`](./doc/FEATURE_MATRIX.md) before writing code.
- **Compute arithmetic before calling `collections.add`:** write `len + 1 -> next` then `list -> collections.add next` instead of inline `collections.add len + 1`.
- **Unwrap `Option`/`Result` explicitly** (`| propagate`, `| fallback`, or `.unwrap`). Never ignore `fs.exists` without unwrapping (`| false`).
- **Print interpolated strings inside the function** (`"Hello, $name!" -> io.show`) rather than piping a bare interpolated-string return value directly into `io.show`, so native codegen always preserves the `string` type tag.
- **Avoid compound comparisons inside `and`/`or`**; prefer nested `yes ->`/`no ->` blocks or intermediate boolean locals.
- **Do not assume OS sandboxing:** native binaries produced by `flow build --native` execute directly with the user's OS permissions. Only build/run trusted sources unless isolated in a container.

## 6. Editor Setup (VS Code)

Syntax highlighting, indentation rules, and command definitions live in `editors/vscode/`. The language server runs over stdio via `./bin/flow lsp`.

## 7. Further Reading

- Overview & examples: [`README.md`](./README.md) · `examples/phase1/` · `examples/phase2/` · `examples/phase3/`
- Language contract: [`doc/FLOWCODE_V1_SPEC.md`](./doc/FLOWCODE_V1_SPEC.md)
- Bare-metal kernels (`@no_std`): [`doc/FREESTANDING_SPEC.md`](./doc/FREESTANDING_SPEC.md) · `examples/kernel/`
- Architecture & ABI: [`ARCHITECT.md`](./ARCHITECT.md)
