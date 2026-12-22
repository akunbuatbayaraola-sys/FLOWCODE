# FlowCode Task Counter (Fase 4 Example)

Contoh end-to-end struktur proyek aplikasi **Flowork OS** yang memisahkan:

- `flowapp.toml`: manifest aplikasi (entry point, UI Slint, allowlist kapabilitas).
- `main.flow`: logika state/bisnis dalam FlowCode (`#CounterState`, `@initial_state`, `@add_task`, `@complete_task`, `@summary_text`).
- `ui/app.slint`: kontrak antarmuka Slint (`TaskCounterWindow`) yang memanggil fungsi publik FlowCode lewat `flowcode::embed::FlowEngine`.

> Batas jujur: crate eksternal `slint` belum ditambahkan ke `Cargo.toml` (FlowCode menjaga *zero external dependencies*). Pengujian otomatis di `tests/embed.rs` memverifikasi penuh manifest, isolasi kapabilitas, marshaling DTO, serta transisi state bisnis melalui `FlowEngine`; rendering window native diuji pada host Rust + Slint terpisah.
