# FlowCode WebAssembly Bridge (`examples/wasm`)

Builds a standalone `.wasm` module (`flowcode_wasm.wasm`) containing the FlowCode lexer, parser, type checker, Typed IR verifier, bytecode compiler, and stack VM with zero external crates.

## Build & Run

```sh
rustup target add wasm32-unknown-unknown
cargo build --manifest-path examples/wasm/Cargo.toml --target wasm32-unknown-unknown --release
node examples/wasm/run.mjs
```

## Sandbox Policy

The WASM bridge allows in-memory stdout/stderr capture only; `fs.*`, `sys.run`, `io.ask`, `sys.now`, `sys.wait`, and `sys.args` are rejected with status `5` (`CapabilityDenied`).
