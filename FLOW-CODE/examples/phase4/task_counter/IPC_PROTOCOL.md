# FlowCode Task Counter — JSON IPC Protocol v1 (Phase 4 Step 4.1)

Canonical newline-delimited JSON (NDJSON) message contract shared between a native Slint host wrapper and a compiled FlowCode worker binary (`examples/phase4/task_counter/main.flow`).

## Transport & Framing

- **Transport:** Non-blocking host `stdin`/`stdout` pipes (or local Unix domain socket with identical framing).
- **Encoding:** UTF-8, one compact JSON object per line terminated by `\n`.
- **UI Frame Budget:** Host never blocks the Slint event loop; each request carries a monotonically increasing `id` (`u64`) for asynchronous response correlation.
- **Capabilities:** Declared in `flowapp.toml` (`capabilities = ["stdout"]`). Any capability missing from the manifest returns structured error `"unsupported_capability:<name>"` (mapped to `FLOW_STATUS_UNSUPPORTED_CAP = -101` in C FFI ABI v1).

## Request Envelope (Host → FlowCode Worker)

```json
{"id":1,"event":"init","payload":{}}
{"id":2,"event":"add_task","payload":{}}
{"id":3,"event":"complete_task","payload":{}}
{"id":4,"event":"cancel","payload":{"target_id":2}}
{"id":5,"event":"shutdown","payload":{}}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | `u64` | Yes | Monotonically increasing request identifier |
| `event` | `string` | Yes | Action name (`init`, `add_task`, `complete_task`, `summary`, `cancel`, `shutdown`) |
| `payload` | `object` | Yes | Event-specific arguments (`{}` when empty) |

## Response Envelope (FlowCode Worker → Host)

Success snapshot:

```json
{"id":2,"state":{"total":1,"done":0,"remaining":1,"summary":"total=1 done=0 remaining=1"},"error":null}
```

Structured failure snapshot:

```json
{"id":9,"state":null,"error":"unknown_event:bogus"}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | `u64` | Yes | Matches the originating request `id` |
| `state` | `object \| null` | Yes | Canonical `#CounterState` snapshot plus derived `remaining` and `summary` |
| `error` | `string \| null` | Yes | `null` on success; structured diagnostic string on failure |

## State Schema (`#CounterState`)

| Field | FlowCode Type | JSON Type | Invariant |
|---|---|---|---|
| `total` | `int` | `integer` | `>= 0` |
| `done` | `int` | `integer` | `0 <= done <= total` |
| `remaining` | `int` | `integer` | `total - done` |
| `summary` | `string` | `string` | `"total=$total done=$done remaining=$remaining"` |

## Lifecycle & Shutdown Guarantees

1. Host spawns compiled worker binary with explicit capability mask from `flowapp.toml`.
2. Host sends `init` (`id: 1`) and renders initial snapshot once received.
3. Invalid JSON lines yield `{"id":0,"state":null,"error":"invalid_json"}` without crashing the worker.
4. On window close, host sends `shutdown`, waits up to `250 ms` for exit code `0`, and terminates the worker to guarantee zero orphan processes.
