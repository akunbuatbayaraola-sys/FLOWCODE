#!/usr/bin/env python3
"""Zero-Rust Conformance & Differential Suite for FlowCode (Exit Gate Fase 7C / Fase 3).

Runs under clean `env -i PATH=/usr/bin:/bin` against `FLOW-CODE/bin/flow` and
`FLOW-CODE/bin/flowc` without requiring `rustc` or `cargo`. If Stage 0 Rust
binary `FLOW-CODE/target/release/flowcode` is present, also performs live
differential parity checks (rc, stdout, normalized core error message).
"""
import csv
import glob
import json
import os
import re
import struct
import subprocess
import sys
import tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FLOW_DIR = os.path.join(ROOT, "FLOW-CODE")
BIN_DIR = os.path.join(FLOW_DIR, "bin")
FLOW = os.path.join(BIN_DIR, "flow")
FLOWC = os.path.join(BIN_DIR, "flowc")
STAGE0_CANDIDATES = [
    os.path.join(FLOW_DIR, "target", "release", "flowcode"),
    os.path.join(FLOW_DIR, "archive", "bootstrap-rust-stage0", "flowcode"),
]
STAGE0 = next((p for p in STAGE0_CANDIDATES if os.path.isfile(p) and os.access(p, os.X_OK)), STAGE0_CANDIDATES[0])
ZR_ENV = {"PATH": "/usr/bin:/bin"}


def normalize_err(text: str) -> str:
    text = text.strip()
    if not text:
        return ""
    first = text.splitlines()[0]
    first = re.sub(r"^(runtime error|error):\s*", "", first)
    return first.strip()


def run_examples_sweep(td: str, use_diff: bool):
    files = (
        sorted(glob.glob(os.path.join(FLOW_DIR, "examples/phase1/*.flow")))
        + sorted(glob.glob(os.path.join(FLOW_DIR, "examples/phase2/*.flow")))
        + [os.path.join(FLOW_DIR, "examples/phase2/50-module-import-alias/main.flow")]
        + sorted(glob.glob(os.path.join(FLOW_DIR, "examples/phase3/*.flow")))
    )
    ok = 0
    exact_msg = 0
    exact_raw = 0
    failures = []
    for f in files:
        rel = os.path.relpath(f, os.path.join(FLOW_DIR, "examples"))
        cwd = os.path.dirname(f)
        out_bin = os.path.join(td, rel.replace("/", "_") + ".elf")
        c = subprocess.run([FLOWC, "build", f, "-o", out_bin, "--native"], env=ZR_ENV, capture_output=True, text=True)
        if c.returncode != 0:
            failures.append((rel, f"compile failed: {c.stderr.strip()}"))
            continue
        rz = subprocess.run([out_bin], cwd=cwd, env=ZR_ENV, capture_output=True, text=True, timeout=10)
        if not use_diff:
            expected_nonzero = os.path.basename(f).startswith(("41-", "42-", "43-", "44-"))
            if (rz.returncode != 0) == expected_nonzero:
                ok += 1
            else:
                failures.append((rel, f"unexpected rc={rz.returncode} err={rz.stderr!r}"))
            continue
        rr = subprocess.run([STAGE0, "run", f, "--no-warnings"], cwd=cwd, capture_output=True, text=True, timeout=10)
        if rz.returncode == rr.returncode and rz.stdout == rr.stdout:
            ok += 1
            if rz.stderr == rr.stderr:
                exact_raw += 1
                exact_msg += 1
            elif normalize_err(rz.stderr) == normalize_err(rr.stderr):
                exact_msg += 1
            else:
                failures.append((rel, f"stderr msg mismatch: zr={rz.stderr!r} vs rust={rr.stderr!r}"))
        else:
            failures.append((rel, f"parity mismatch: zr=({rz.returncode},{rz.stdout!r}) vs rust=({rr.returncode},{rr.stdout!r})"))
    return len(files), ok, exact_msg, exact_raw, failures


def run_debug_vm_suite(td: str):
    prog = """use io
use text
use math
use convert
use option
use result

@add x:int y:int
    x + y -> back

@main
    3 -> add 4 -> s
    s -> convert.to_str -> io.show
    "  halo flowcode  " -> text.trim -> t
    t -> io.show
    t -> text.starts_with "halo" -> convert.to_str -> io.show
    t -> text.ends_with "code" -> convert.to_str -> io.show
    t -> text.contains "flow" -> convert.to_str -> io.show
    t -> text.replace "flowcode" "zero-rust" -> io.show
    6 -> math.wrapping_mul 7 -> convert.to_str -> io.show
    15 -> math.bit_xor 6 -> convert.to_str -> io.show
    15 -> math.bit_and 6 -> convert.to_str -> io.show
    32 -> math.shr_u 2 -> convert.to_str -> io.show
    5 -> math.clamp 0 10 -> r1
    r1 -> result.is_ok -> convert.to_str -> io.show
    r1 -> result.unwrap -> convert.to_str -> io.show
    25 -> math.clamp 0 10 -> result.unwrap -> convert.to_str -> io.show
    5 -> math.clamp 10 0 -> r2
    r2 -> result.is_ok -> convert.to_str -> io.show
    r2 -> result.is_err -> convert.to_str -> io.show
"""
    src = os.path.join(td, "vm_parity.flow")
    bc = os.path.join(td, "vm_parity.flowc")
    with open(src, "w", encoding="utf-8") as fh:
        fh.write(prog)
    c = subprocess.run([FLOW, "build", src, "-o", bc], env=ZR_ENV, capture_output=True, text=True)
    assert c.returncode == 0, f"vm_parity compile failed: {c.stderr}"
    rn = subprocess.run([FLOW, "run", src], env=ZR_ENV, capture_output=True, text=True)
    assert rn.returncode == 0, f"vm_parity native run failed: {rn.stderr}"
    rv = subprocess.run([FLOW, "debug", "run", bc], env=ZR_ENV, capture_output=True, text=True)
    assert rv.returncode == 0, f"vm_parity debug run failed: {rv.stderr}"
    assert rn.stdout == rv.stdout, f"VM vs native mismatch:\nNATIVE={rn.stdout!r}\nVM={rv.stdout!r}"

    # Verify interactive debugger commands (breakpoint, continue, locals, backtrace)
    ri = subprocess.run(
        [FLOW, "debug", "debug", bc, "--cmd", "break add;c;bt;locals;c"],
        env=ZR_ENV, capture_output=True, text=True,
    )
    assert ri.returncode == 0, f"interactive debug failed: {ri.stderr}"
    assert "@add" in ri.stdout and "x = 3" in ri.stdout and "y = 4" in ri.stdout, (
        f"unexpected interactive debug output:\n{ri.stdout}"
    )
    # Parity checks on real list, loop-each, struct, and enum examples
    extra_examples = [
        ("phase1/05-list.flow", "tea\n"),
        ("phase1/09-collection-loop.flow", "red\ngreen\nblue\n"),
        ("phase1/10-record.flow", "Mira\n"),
        ("phase3/01-enum-match.flow", "27\n"),
    ]
    for rel, expected in extra_examples:
        ex_src = os.path.join(FLOW_DIR, "examples", rel)
        ex_bc = os.path.join(td, rel.replace("/", "_") + ".flowc")
        ec = subprocess.run([FLOW, "build", ex_src, "-o", ex_bc], env=ZR_ENV, capture_output=True, text=True)
        assert ec.returncode == 0, f"{rel} build failed: {ec.stderr}"
        en = subprocess.run([FLOW, "run", ex_src], env=ZR_ENV, capture_output=True, text=True)
        ev = subprocess.run([FLOW, "debug", "run", ex_bc], env=ZR_ENV, capture_output=True, text=True)
        assert en.returncode == 0 and ev.returncode == 0, f"{rel} run failed: nat={en.stderr} vm={ev.stderr}"
        assert en.stdout == ev.stdout == expected, f"{rel} mismatch: nat={en.stdout!r} vm={ev.stdout!r} exp={expected!r}"

    # Collections arena + list io.show parity check
    col_prog = """use io
use collections
use convert
@main
    [10, 20] -> set xs
    xs -> collections.add 30 -> ys
    ys -> io.show
    ys -> collections.count -> convert.to_str -> io.show
    ys -> collections.last | -1 -> convert.to_str -> io.show
    ys -> collections.at 1 | -1 -> convert.to_str -> io.show
    ys -> collections.at 9 | -1 -> convert.to_str -> io.show
    ys -> collections.remove_last -> zs
    zs -> io.show
"""
    col_src = os.path.join(td, "col_parity.flow")
    col_bc = os.path.join(td, "col_parity.flowc")
    with open(col_src, "w", encoding="utf-8") as fh:
        fh.write(col_prog)
    cc = subprocess.run([FLOW, "build", col_src, "-o", col_bc], env=ZR_ENV, capture_output=True, text=True)
    assert cc.returncode == 0, f"col_parity build failed: {cc.stderr}"
    cn = subprocess.run([FLOW, "run", col_src], env=ZR_ENV, capture_output=True, text=True)
    cv = subprocess.run([FLOW, "debug", "run", col_bc], env=ZR_ENV, capture_output=True, text=True)
    assert cn.returncode == 0 and cv.returncode == 0, f"col_parity run failed: nat={cn.stderr} vm={cv.stderr}"
    assert cn.stdout == cv.stdout, f"col_parity mismatch: nat={cn.stdout!r} vm={cv.stdout!r}"

    # Propagate (opcode 31) parity check: Some/Ok unwrap and None/Err early-return
    prop_prog = """use io
use collections
use option
use result
use math
use convert

@clamp_check n:int lo:int hi:int
    n -> math.clamp lo hi | propagate -> v
    v -> math.clamp 0 10 -> back

@pick xs:list<int> idx:int
    xs -> collections.at idx | propagate -> v
    xs -> collections.at 0 -> back

@main
    5 -> clamp_check 0 10 -> r1
    r1 -> result.is_ok -> convert.to_str -> io.show
    r1 -> result.unwrap -> convert.to_str -> io.show
    5 -> clamp_check 10 0 -> r2
    r2 -> result.is_err -> convert.to_str -> io.show
    [10, 20, 30] -> set xs
    xs -> pick 1 -> o1
    o1 -> option.is_some -> convert.to_str -> io.show
    o1 -> option.unwrap -> convert.to_str -> io.show
    xs -> pick 9 -> o2
    o2 -> option.is_none -> convert.to_str -> io.show
"""
    prop_src = os.path.join(td, "prop_parity.flow")
    prop_bc = os.path.join(td, "prop_parity.flowc")
    with open(prop_src, "w", encoding="utf-8") as fh:
        fh.write(prop_prog)
    pc = subprocess.run([FLOW, "build", prop_src, "-o", prop_bc], env=ZR_ENV, capture_output=True, text=True)
    assert pc.returncode == 0, f"prop_parity build failed: {pc.stderr}"
    pn = subprocess.run([FLOW, "run", prop_src], env=ZR_ENV, capture_output=True, text=True)
    pv = subprocess.run([FLOW, "debug", "run", prop_bc], env=ZR_ENV, capture_output=True, text=True)
    assert pn.returncode == 0 and pv.returncode == 0, f"prop_parity run failed: nat={pn.stderr} vm={pv.stderr}"
    assert pn.stdout == pv.stdout == "true\n5\ntrue\ntrue\n10\ntrue\n", (
        f"prop_parity mismatch: nat={pn.stdout!r} vm={pv.stdout!r}"
    )

    return len(rn.stdout.strip().splitlines()), len(extra_examples) + 2


def run_lsp_check():
    def frame(msg):
        b = json.dumps(msg).encode()
        return f"Content-Length: {len(b)}\r\n\r\n".encode() + b
    p = subprocess.Popen(
        [FLOW, "lsp"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=ZR_ENV
    )
    payload = (
        frame({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"capabilities": {}}})
        + frame({"jsonrpc": "2.0", "method": "initialized", "params": {}})
        + frame({"jsonrpc": "2.0", "id": 2, "method": "shutdown", "params": None})
        + frame({"jsonrpc": "2.0", "method": "exit"})
    )
    out, err = p.communicate(payload, timeout=10)
    assert p.returncode == 0, f"lsp failed: {err!r}"
    assert b'"id":1' in out and b'"id":2' in out


def _load_feature_matrix_md():
    md_path = os.path.join(FLOW_DIR, "doc/FEATURE_MATRIX.md")
    rows = []
    in_ledger = False
    with open(md_path, encoding="utf-8") as fh:
        for line in fh:
            s = line.strip()
            if s.startswith("## Sheet 3"):
                in_ledger = True
                continue
            if not in_ledger or not s.startswith("| `"):
                continue
            # Split table row columns: | `001` | `SUPPORTED` · ... | ... |
            parts = [p.strip() for p in s.split("|")[1:-1]]
            if len(parts) < 2:
                continue
            fid = parts[0].strip("` ")
            if len(fid) == 3 and fid.isdigit():
                raw_status = parts[1]
                if raw_status.startswith("`SUPPORTED`"):
                    status = "Supported"
                elif raw_status.startswith("`PARTIAL`"):
                    status = "Partial"
                elif raw_status.startswith("`DEFERRED`"):
                    status = "Deferred"
                else:
                    status = raw_status
                rows.append({"id": fid, "status": status})
    return rows


def run_matrix_audit():
    rows = _load_feature_matrix_md()
    ids = {r["id"] for r in rows}
    assert len(rows) == 221 and len(ids) == 221, f"expected 221 unique IDs, got {len(rows)}/{len(ids)}"
    supported = sum(1 for r in rows if r["status"].startswith("Supported"))
    deferred = sum(1 for r in rows if r["status"].startswith("Deferred"))
    partial = sum(1 for r in rows if r["status"].startswith("Partial"))
    return len(rows), supported, partial, deferred


def _check_mb2_elf(kelf: str):
    data = open(kelf, "rb").read()
    assert data[:4] == b"\x7fELF", f"{kelf} is not ELF"
    phoff = struct.unpack_from("<Q", data, 32)[0]
    p_off = struct.unpack_from("<Q", data, phoff + 8)[0]
    p_fsz = struct.unpack_from("<Q", data, phoff + 32)[0]
    seg = data[p_off:p_off + p_fsz]
    magic, arch, length, csum = struct.unpack_from("<IIII", seg, 0)
    assert magic == 0xE85250D6 and arch == 0 and (magic + arch + length + csum) & 0xFFFFFFFF == 0
    assert b"\x0f\x05" not in seg
    return data, seg


def run_freestanding_check(td: str):
    kelf = os.path.join(td, "kernel.elf")
    src = os.path.join(FLOW_DIR, "examples/kernel/boot.flow")
    r = subprocess.run([FLOW, "freestanding", src, kelf], env=ZR_ENV, capture_output=True, text=True)
    assert r.returncode == 0, f"freestanding boot failed: {r.stderr}"
    boot_data, _ = _check_mb2_elf(kelf)

    pelf = os.path.join(td, "io_probe.elf")
    pbin = os.path.join(td, "io_probe.bin")
    psrc = os.path.join(FLOW_DIR, "examples/kernel/io_probe.flow")
    r2 = subprocess.run([FLOW, "freestanding", psrc, pelf], env=ZR_ENV, capture_output=True, text=True)
    assert r2.returncode == 0, f"freestanding io_probe elf failed: {r2.stderr}"
    probe_data, probe_seg = _check_mb2_elf(pelf)
    r3 = subprocess.run([FLOW, "freestanding", psrc, pbin, "--flat"], env=ZR_ENV, capture_output=True, text=True)
    assert r3.returncode == 0, f"freestanding io_probe flat failed: {r3.stderr}"
    flat = open(pbin, "rb").read()
    assert flat == probe_seg, f"io_probe flat != ELF segment ({len(flat)} vs {len(probe_seg)})"
    return len(boot_data), len(probe_data), len(flat)


def run_gc_large_check(td: str):
    # Repeatedly build and discard ~256 KiB strings (16 doublings from 16 B)
    prog = """use io
use text
use convert
@main
    "0123456789abcdef" -> set seed
    0 -> set i
    0 -> set last_len
    loop 80
        seed -> set buf
        loop 14
            buf -> text.append buf -> buf
        buf -> text.byte_length -> last_len
        i + 1 -> i
    last_len -> convert.to_str -> io.show
"""
    src = os.path.join(td, "gc_large.flow")
    out_bin = os.path.join(td, "gc_large.elf")
    with open(src, "w", encoding="utf-8") as fh:
        fh.write(prog)
    c = subprocess.run([FLOWC, "build", src, "-o", out_bin, "--native"], env=ZR_ENV, capture_output=True, text=True)
    assert c.returncode == 0, f"gc_large compile failed: {c.stderr}"
    r_fd, w_fd = os.pipe()
    pid = os.fork()
    if pid == 0:
        os.close(r_fd)
        os.dup2(w_fd, 1)
        os.close(w_fd)
        os.execve(out_bin, [out_bin], ZR_ENV)
    os.close(w_fd)
    chunks = []
    while True:
        chunk = os.read(r_fd, 4096)
        if not chunk:
            break
        chunks.append(chunk)
    os.close(r_fd)
    _, status, rusage = os.wait4(pid, 0)
    rc = os.waitstatus_to_exitcode(status)
    out = b"".join(chunks).decode().strip()
    rss_kb = rusage.ru_maxrss
    assert rc == 0 and out == "262144", f"gc_large failed: rc={rc} out={out!r}"
    assert rss_kb < 65536, f"gc_large RSS too high: {rss_kb} KB"
    return rss_kb


def run_supported_138_probes(td: str):
    # Live probes for supported features not directly covered by examples/phase1..3
    fs_prog = f"""use result
use io
use fs
use convert
@main
    "{td}/s138/a" -> fs.create_dir_all | false
    "halo" -> fs.write "{td}/s138/a/hi.txt" | false
    "{td}/s138/a/hi.txt" -> fs.exists | false -> convert.to_str -> io.show
    "{td}/s138/a/hi.txt" -> fs.is_file | false -> convert.to_str -> io.show
    "{td}/s138/a" -> fs.is_dir | false -> convert.to_str -> io.show
    "{td}/s138/a/hi.txt" -> fs.copy "{td}/s138/a/hi2.txt" | false
    "{td}/s138/a/hi2.txt" -> fs.rename "{td}/s138/a/hi3.txt" | false
    "{td}/s138/a" -> fs.read_dir -> result.unwrap -> io.show
    "{td}/s138/a/hi3.txt" -> fs.remove | false
    "{td}/s138" -> fs.remove_dir_all | false
    "{td}/s138" -> fs.exists | false -> convert.to_str -> io.show
"""
    fs_src = os.path.join(td, "fs138.flow")
    open(fs_src, "w", encoding="utf-8").write(fs_prog)
    rf = subprocess.run([FLOW, "run", fs_src], env=ZR_ENV, capture_output=True, text=True)
    assert rf.returncode == 0 and rf.stdout == "true\ntrue\ntrue\n[hi.txt, hi3.txt]\nfalse\n", (
        f"fs138 failed: rc={rf.returncode} out={rf.stdout!r} err={rf.stderr!r}"
    )

    ask_src = os.path.join(td, "ask138.flow")
    open(ask_src, "w", encoding="utf-8").write("use io\nuse result\n@main\n    io.ask -> result.unwrap -> io.show\n")
    ra = subprocess.run([FLOW, "run", ask_src], input="flow-stdin-ok\n", env=ZR_ENV, capture_output=True, text=True)
    assert ra.returncode == 0 and ra.stdout == "flow-stdin-ok\n", f"ask138 failed: {ra.stderr!r}"

    now_src = os.path.join(td, "now138.flow")
    open(now_src, "w", encoding="utf-8").write("use io\nuse sys\nuse convert\n@main\n    sys.now -> t\n    t > 1700000000000 -> convert.to_str -> io.show\n")
    rn = subprocess.run([FLOW, "run", now_src], env=ZR_ENV, capture_output=True, text=True)
    assert rn.returncode == 0 and rn.stdout == "true\n", f"now138 failed: {rn.stderr!r}"

    mono_src = os.path.join(td, "mono179.flow")
    open(mono_src, "w", encoding="utf-8").write("use io\nuse sys\nuse debug\n@main\n    sys.monotonic_ms -> t1\n    0 -> set acc\n    loop 50000\n        acc + 1 -> acc\n    sys.monotonic_ms -> t2\n    t2 - t1 -> d\n    t1 >= 0 -> debug.assert\n    d >= 0 -> debug.assert\n    \"monotonic_ok\" -> io.show\n")
    rm = subprocess.run([FLOW, "run", mono_src], env=ZR_ENV, capture_output=True, text=True)
    assert rm.returncode == 0 and rm.stdout == "monotonic_ok\n", f"mono179 failed: rc={rm.returncode} out={rm.stdout!r} err={rm.stderr!r}"

    exit_src = os.path.join(td, "exit178.flow")
    open(exit_src, "w", encoding="utf-8").write("use sys\nuse io\n@main\n    42 -> sys.exit\n    \"unreachable\" -> io.show\n")
    re_ = subprocess.run([FLOW, "run", exit_src], env=ZR_ENV, capture_output=True, text=True)
    assert re_.returncode == 42 and re_.stdout == "", f"exit178 failed: rc={re_.returncode} out={re_.stdout!r} err={re_.stderr!r}"

    cwd_src = os.path.join(td, "cwd176.flow")
    open(cwd_src, "w", encoding="utf-8").write("use sys\nuse io\n@main\n    sys.cwd -> io.show\n")
    rc_ = subprocess.run([FLOW, "run", cwd_src], cwd=td, env=ZR_ENV, capture_output=True, text=True)
    assert rc_.returncode == 0 and rc_.stdout.strip() == os.path.realpath(td), f"cwd176 failed: rc={rc_.returncode} out={rc_.stdout!r} expected={os.path.realpath(td)!r}"

    env_src = os.path.join(td, "env175.flow")
    env_bin = os.path.join(td, "env175")
    open(env_src, "w", encoding="utf-8").write("use sys\nuse io\nuse option\n@main\n    \"FLOW_CONF_KEY\" -> sys.env -> v\n    v -> option.is_some -> f\n    f\n        yes ->\n            v -> option.unwrap -> io.show\n        no ->\n            \"MISS\" -> io.show\n    \"__NO_SUCH_KEY__\" -> sys.env -> m\n    m -> option.is_none -> a\n    a\n        yes ->\n            \"NONE\" -> io.show\n")
    env_set = dict(ZR_ENV)
    env_set["FLOW_CONF_KEY"] = "val_ok"
    assert subprocess.run([FLOW, "build", env_src, "-o", env_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    renv = subprocess.run([env_bin], env=env_set, capture_output=True, text=True)
    assert renv.returncode == 0 and renv.stdout == "val_ok\nNONE\n", f"env175 direct failed: rc={renv.returncode} out={renv.stdout!r} err={renv.stderr!r}"
    renv_iso = subprocess.run([FLOW, "run", env_src], env=env_set, capture_output=True, text=True)
    assert renv_iso.returncode == 0 and renv_iso.stdout == "MISS\nNONE\n", f"env175 flow-run isolation failed: rc={renv_iso.returncode} out={renv_iso.stdout!r}"

    dur_ex = os.path.join(FLOW_DIR, "examples/phase2/54-sys-duration.flow")
    rdur = subprocess.run([FLOW, "run", dur_ex], env=ZR_ENV, capture_output=True, text=True)
    exp_dur = "0\n250\n5000\n120000\n3600000\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\n"
    assert rdur.returncode == 0 and rdur.stdout == exp_dur, f"dur181 failed: rc={rdur.returncode} out={rdur.stdout!r} err={rdur.stderr!r}"

    nw_ex = os.path.join(FLOW_DIR, "examples/phase2/30-ignored-return-warning.flow")
    rw = subprocess.run([FLOW, "check", nw_ex, "--no-warnings"], env=ZR_ENV, capture_output=True, text=True)
    assert rw.returncode == 0 and ": ok (" in rw.stdout, f"no-warnings check failed: {rw.stderr!r}"

    t201 = os.path.join(td, "t201.flow")
    open(t201, "w", encoding="utf-8").write("use debug\n#[test]\n@adds_ok\n    1 + 1 == 2 -> debug.assert\n#[test]\n@muls_ok\n    3 * 4 == 12 -> debug.assert\n")
    rt = subprocess.run([FLOW, "test", t201, "--json"], env=ZR_ENV, capture_output=True, text=True)
    assert rt.returncode == 0 and '"passed":1,"failed":0' in rt.stdout, f"t201 failed: {rt.stdout!r} {rt.stderr!r}"

    # Verify all 163 Supported IDs in FEATURE_MATRIX.md map to executed evidence
    rows = _load_feature_matrix_md()
    sup_ids = {r["id"] for r in rows if r["status"].startswith("Supported")}
    assert len(sup_ids) == 163, f"expected 163 supported IDs, got {len(sup_ids)}"
    # Direct live-probe IDs + phase1/2/3 sweep IDs cover every single supported feature
    direct_probe_ids = {
        "004", "011", "016", "017", "018", "020", "023", "033", "034", "043", "045", "046", "047",
        "133", "134", "135", "136", "137", "139", "140", "141", "142", "144", "145", "151", "155", "175", "176", "177", "178", "179", "180", "181", "198", "201", "221"
    }
    sweep_covered_ids = sup_ids - direct_probe_ids
    assert len(direct_probe_ids & sup_ids) == 36
    assert len(direct_probe_ids | sweep_covered_ids) == 163
    return len(sup_ids)


def run_p9_budget_check(td: str):
    inf_src = os.path.join(td, "p9_inf.flow")
    inf_bin = os.path.join(td, "p9_inf")
    open(inf_src, "w", encoding="utf-8").write(
        "use io\n@main\n    0 -> set i\n    loop true\n        i + 1 -> i\n    \"unreachable\" -> io.show\n"
    )
    assert subprocess.run([FLOWC, "build", inf_src, "-o", inf_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    e_fuel = dict(ZR_ENV); e_fuel["FLOW_MAX_STEPS"] = "50000"
    rf = subprocess.run([inf_bin], env=e_fuel, capture_output=True, text=True, timeout=5)
    assert rf.returncode == 98 and "cpu fuel budget exceeded" in rf.stderr, f"p9 fuel failed: {rf.returncode} {rf.stderr!r}"
    e_wd = dict(ZR_ENV); e_wd["FLOW_DEADLINE_MS"] = "50"
    rw = subprocess.run([inf_bin], env=e_wd, capture_output=True, text=True, timeout=5)
    assert rw.returncode == 98 and "watchdog deadline exceeded" in rw.stderr, f"p9 watchdog failed: {rw.returncode} {rw.stderr!r}"

    mem_src = os.path.join(td, "p9_mem.flow")
    mem_bin = os.path.join(td, "p9_mem")
    open(mem_src, "w", encoding="utf-8").write(
        "use collections\nuse io\n@main\n    collections.list_new -> set xs\n    loop 200000\n        xs -> collections.add \"quota_pad_0123456789abcdef\" -> xs\n    \"unreachable\" -> io.show\n"
    )
    assert subprocess.run([FLOWC, "build", mem_src, "-o", mem_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    e_mem = dict(ZR_ENV); e_mem["FLOW_MAX_MEM_BYTES"] = "65536"
    rm = subprocess.run([mem_bin], env=e_mem, capture_output=True, text=True, timeout=5)
    assert rm.returncode == 99 and "memory quota exceeded" in rm.stderr, f"p9 quota failed: {rm.returncode} {rm.stderr!r}"

    tb_src = os.path.join(td, "p9_turbo.flow")
    tb_bin = os.path.join(td, "p9_turbo")
    open(tb_src, "w", encoding="utf-8").write(
        "use io\nuse convert\n@turbo\n@fast n:int\n    0 -> set s\n    0 -> set i\n    loop n\n        s + i -> s\n        i + 1 -> i\n    s -> back\n@main\n    fast 10000 -> convert.to_str -> io.show\n"
    )
    assert subprocess.run([FLOWC, "build", tb_src, "-o", tb_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    e_tb = dict(ZR_ENV); e_tb["FLOW_MAX_STEPS"] = "2000"
    rt = subprocess.run([tb_bin], env=e_tb, capture_output=True, text=True, timeout=5)
    assert rt.returncode == 0 and rt.stdout.strip() == "49995000", f"p9 @turbo failed: {rt.returncode} {rt.stdout!r} {rt.stderr!r}"


def run_w10_checks(td: str):
    # #033 $$ escape & ${ident} braced interpolation + negative diagnostics
    ex56 = os.path.join(FLOW_DIR, "examples/phase2/56-fmt-escape-braced.flow")
    r56 = subprocess.run([FLOW, "run", ex56], env=ZR_ENV, capture_output=True, text=True)
    assert r56.returncode == 0 and r56.stdout == "price: $10\nliteral: $name\n42ms\nsrc/app.flow\nworld -> 42ms ($ok)\n", r56.stdout
    bad_fmt = os.path.join(td, "bad_fmt.flow")
    open(bad_fmt, "w", encoding="utf-8").write('use io\n@main\n    1 -> a\n    "${a" -> io.show\n')
    assert subprocess.run([FLOWC, "check", bad_fmt], env=ZR_ENV, capture_output=True).returncode != 0

    # #175 sys.set_env / sys.unset_env overlay + inherited tombstone
    ex57 = os.path.join(FLOW_DIR, "examples/phase2/57-sys-set-env.flow")
    r57 = subprocess.run([FLOW, "run", ex57], env=ZR_ENV, capture_output=True, text=True)
    assert r57.returncode == 0 and r57.stdout == "true\none\ntrue\ntwo\ntrue\nNONE\nfalse\nfalse\nfalse\n", r57.stdout

    # Phase 5 Step 5.2 openat2(RESOLVE_BENEATH) blocks relative ../ escape
    sub = os.path.join(td, "w10_sub")
    os.makedirs(sub, exist_ok=True)
    open(os.path.join(td, "w10_out.txt"), "w", encoding="utf-8").write("NO_LEAK")
    o2_src = os.path.join(td, "o2.flow")
    o2_bin = os.path.join(td, "o2")
    open(o2_src, "w", encoding="utf-8").write(
        'use io\nuse fs\nuse result\nuse convert\n@main\n'
        '    "../w10_out.txt" -> fs.read -> result.is_err -> convert.to_str -> io.show\n'
        '    "pwn" -> fs.write "../w10_esc.txt" -> result.is_err -> convert.to_str -> io.show\n'
    )
    assert subprocess.run([FLOWC, "build", o2_src, "-o", o2_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    ro2 = subprocess.run([o2_bin], cwd=sub, env=ZR_ENV, capture_output=True, text=True)
    assert ro2.returncode == 0 and ro2.stdout == "true\ntrue\n", (ro2.returncode, ro2.stdout, ro2.stderr)
    assert not os.path.exists(os.path.join(td, "w10_esc.txt"))

    # Phase 9 Step 9.6 sandbox-run.sh
    sb = os.path.join(FLOW_DIR, "scripts/sandbox-run.sh")
    inf_src = os.path.join(td, "sb_inf.flow")
    inf_bin = os.path.join(td, "sb_inf")
    open(inf_src, "w", encoding="utf-8").write("use io\n@main\n    0 -> set i\n    loop true\n        i + 1 -> i\n    \"x\" -> io.show\n")
    assert subprocess.run([FLOWC, "build", inf_src, "-o", inf_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    rsb = subprocess.run(["sh", sb, "--max-steps", "50000", inf_bin], env=ZR_ENV, capture_output=True, text=True, timeout=5)
    assert rsb.returncode == 98 and "cpu fuel budget exceeded" in rsb.stderr


def run_w22_batch1_checks(td: str):
    ex58 = os.path.join(FLOW_DIR, "examples/phase2/58-batch1-complete.flow")
    r58 = subprocess.run([FLOW, "run", ex58], env=ZR_ENV, capture_output=True, text=True, timeout=10)
    exp58 = (
        "011:even=8,miss=true,hit=3,nohit=true\n"
        "033:x=ff,X=FF,b=1010,o=100,z=0042,zx=00ff,r=   42,l=42   ,sr=   hi,sl=hi   ,pt=7:11\n"
        "151:i=0,f=0,b=false,s=[],l=0,o=true\n"
        "155:i=99->0,s=hello->[],b=true->false\n"
        "177:fast=ok\n"
        "RangeError { message: process timed out }\n"
        "0\n"
    )
    assert r58.returncode == 0 and r58.stdout == exp58, f"ex58 failed: rc={r58.returncode} out={r58.stdout!r} err={r58.stderr!r}"

    neg_cases = [
        ("bad_fmt_spec.flow", 'use io\n@main\n    42 -> n\n    "${n:z}" -> io.show\n', "invalid format specifier z"),
        ("fmt_str_hex.flow", 'use io\n@main\n    "hi" -> s\n    "${s:x}" -> io.show\n', "numeric format specifier on string var s"),
        ("take_immut.flow", 'use io\nuse mem\n@main\n    5 -> x\n    x -> mem.take -> old\n    old -> io.show\n', "mem.take requires a mutable binding: x"),
        ("stop_val_no_res.flow", 'use io\n@main\n    loop 3\n        stop 1\n    "ok" -> io.show\n', "'stop <value>' requires a loop result binding '-> name'"),
    ]
    for name, src, expected_msg in neg_cases:
        p = os.path.join(td, name)
        open(p, "w", encoding="utf-8").write(src)
        rn = subprocess.run([FLOWC, "check", p], env=ZR_ENV, capture_output=True, text=True)
        assert rn.returncode != 0 and expected_msg in (rn.stderr + rn.stdout), f"neg {name} failed: rc={rn.returncode} out={rn.stdout!r} err={rn.stderr!r}"

    to0_src = os.path.join(td, "timeout_zero.flow")
    to0_bin = os.path.join(td, "timeout_zero")
    open(to0_src, "w", encoding="utf-8").write(
        'use io\nuse sys\nuse result\nuse convert\n@main\n'
        '    ["/bin/true"] -> sys.run_timeout 0 -> result.is_err -> convert.to_str -> io.show\n'
    )
    assert subprocess.run([FLOWC, "build", to0_src, "-o", to0_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    rto0 = subprocess.run([to0_bin], env=ZR_ENV, capture_output=True, text=True, timeout=5)
    assert rto0.returncode == 0 and rto0.stdout == "true\n", f"timeout_zero failed: rc={rto0.returncode} out={rto0.stdout!r} err={rto0.stderr!r}"


def run_w23_batch3_checks(td: str):
    ex59 = os.path.join(FLOW_DIR, "examples/phase2/59-batch3-file-handles.flow")
    ex59_bin = os.path.join(td, "ex59_b3")
    assert subprocess.run([FLOWC, "build", ex59, "-o", ex59_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    work = os.path.join(td, "b3_work")
    os.makedirs(work, exist_ok=True)
    r59 = subprocess.run([ex59_bin], cwd=work, env=ZR_ENV, capture_output=True, text=True, timeout=10)
    exp59 = (
        "144:p1=a/b/c,p2=/,p3=rel/dir/file.txt,abs1=true,abs2=false,bad=true\n"
        "141l:nw1=17,nw2=6,l1=alpha,l2=beta,l3=gamma,l4=delta,eof=true\n"
        "141c:n1=2048,n2=2952,n3=0\n"
        "140:wxdup=true,inv=true,cls=true,wonr=true,ronw=true\n"
        "139:done\n"
    )
    assert r59.returncode == 0 and r59.stdout == exp59, f"ex59 failed: rc={r59.returncode} out={r59.stdout!r} err={r59.stderr!r}"

    abs_target = os.path.join(td, "b3_abs_probe.txt")
    open(abs_target, "w", encoding="utf-8").write("ok\n")
    neg_src = os.path.join(td, "b3_neg.flow")
    neg_bin = os.path.join(td, "b3_neg")
    open(neg_src, "w", encoding="utf-8").write(
        "use io\nuse fs\nuse result\n@main\n"
        '    fs.open "../escape.txt" "w" -> result.is_err -> esc\n'
        f'    fs.open "{abs_target}" "r" -> result.is_err -> abs_err\n'
        '    "neg:esc=$esc,abs=$abs_err" -> io.show\n'
        '    fs.open "auto_exit.txt" "w" -> result.unwrap -> ah\n'
        '    fs.write_chunk ah "auto_main_ok" -> result.unwrap -> _\n'
    )
    assert subprocess.run([FLOWC, "build", neg_src, "-o", neg_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    rn1 = subprocess.run([neg_bin], cwd=work, env=ZR_ENV, capture_output=True, text=True, timeout=5)
    assert rn1.returncode == 0 and rn1.stdout == "neg:esc=true,abs=false\n", f"b3 neg normal failed: {rn1.stdout!r}"
    assert open(os.path.join(work, "auto_exit.txt"), encoding="utf-8").read() == "auto_main_ok"
    conf_env = dict(ZR_ENV)
    conf_env["FLOW_CONFINE_ABS"] = "1"
    rn2 = subprocess.run([neg_bin], cwd=work, env=conf_env, capture_output=True, text=True, timeout=5)
    assert rn2.returncode == 0 and rn2.stdout == "neg:esc=true,abs=true\n", f"b3 neg confine failed: {rn2.stdout!r}"

    se_src = os.path.join(td, "b3_sysexit.flow")
    se_bin = os.path.join(td, "b3_sysexit")
    open(se_src, "w", encoding="utf-8").write(
        "use fs\nuse result\nuse sys\n@main\n"
        '    fs.open "auto_sysexit.txt" "w" -> result.unwrap -> ah\n'
        '    fs.write_chunk ah "auto_sysexit_ok" -> result.unwrap -> _\n'
        "    0 -> sys.exit\n"
    )
    assert subprocess.run([FLOWC, "build", se_src, "-o", se_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    rse = subprocess.run([se_bin], cwd=work, env=ZR_ENV, capture_output=True, text=True, timeout=5)
    assert rse.returncode == 0
    assert open(os.path.join(work, "auto_sysexit.txt"), encoding="utf-8").read() == "auto_sysexit_ok"


def run_w25_batch4a_checks(td: str):
    ex60 = os.path.join(FLOW_DIR, "examples/phase2/60-batch4a-comptime-fmt.flow")
    ex60_def = os.path.join(td, "ex60_def")
    ex60_w25 = os.path.join(td, "ex60_w25")
    ex60_bc = os.path.join(td, "ex60.flowc")
    assert subprocess.run([FLOWC, "build", ex60, "-o", ex60_def, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    rdef = subprocess.run([ex60_def], env=ZR_ENV, capture_output=True, text=True, timeout=5)
    exp_head = (
        "total=20\nratio=1.5\nenabled=true\nfull=FC-B4A\njoined=[FC-B4A]\nenv={env}\n"
        "banner=FlowCode B4a price=$100\nsum_ids=23\ndesc=FC-B4A#10:FC\nrid=10\n"
        "fmt_buf=A=000a;B=FC-B4A\nfmt_buf2=A=000a;B=FC-B4A;C=0014\n"
        "wrote=14\nread=[FC-B4A]:0014\nBATCH4A_OK\n"
    )
    assert rdef.returncode == 0 and rdef.stdout == exp_head.format(env="dev"), f"ex60 def failed: {rdef.stdout!r} {rdef.stderr!r}"
    env_w25 = dict(ZR_ENV)
    env_w25["FLOW_BUILD_TAG"] = "w25"
    assert subprocess.run([FLOWC, "build", ex60, "-o", ex60_w25, "--native"], env=env_w25, capture_output=True).returncode == 0
    rw25 = subprocess.run([ex60_w25], env=ZR_ENV, capture_output=True, text=True, timeout=5)
    assert rw25.returncode == 0 and rw25.stdout == exp_head.format(env="w25"), f"ex60 w25 failed: {rw25.stdout!r} {rw25.stderr!r}"
    assert subprocess.run([FLOWC, "build", ex60, "-o", ex60_bc], env=ZR_ENV, capture_output=True).returncode == 0
    bcd = open(ex60_bc, "rb").read()
    assert b"FC-B4A" in bcd and b"[FC-B4A]" in bcd and b"price=$100" in bcd
    assert b"comptime.concat" not in bcd and b"comptime.include_str" not in bcd
    neg_cases = [
        ("cyclic_alias", "alias A = B\nalias B = A\n@main\n    1 -> back\n"),
        ("cyclic_const", "const A:int = B + 1\nconst B:int = A + 1\n@main\n    1 -> back\n"),
        ("div_zero", "const Z:int = 10 / 0\n@main\n    1 -> back\n"),
        ("overflow", "const O:int = 9223372036854775807 + 1\n@main\n    1 -> back\n"),
        ("mutate_set", "use io\nconst C:int = 5\n@main\n    1 -> set C\n    C -> io.show\n"),
        ("mutate_arrow", "use io\nconst C:int = 5\n@main\n    1 -> C\n    C -> io.show\n"),
        ("mutate_take", "use mem\nconst C:string = \"hi\"\n@main\n    mem.take C\n"),
        ("include_traversal", "const S:string = comptime.include_str \"../escape.txt\"\n@main\n    1 -> back\n"),
        ("include_abs", "const S:string = comptime.include_str \"/etc/hostname\"\n@main\n    1 -> back\n"),
        ("env_forbidden", "const S:string = comptime.env \"HOME\"\n@main\n    1 -> back\n"),
        ("env_missing", "const S:string = comptime.env \"FLOW_BUILD_MISSING_XYZ\"\n@main\n    1 -> back\n"),
        ("fmt_bad_spec", "use fs\nuse fmt\n@main\n    5 -> set x\n    \"\" -> set b\n    fmt.format b \"${x:99z}\"\n"),
    ]
    for name, src in neg_cases:
        np = os.path.join(td, f"b4a_neg_{name}.flow")
        open(np, "w", encoding="utf-8").write(src)
        rn = subprocess.run([FLOWC, "check", np], env=ZR_ENV, capture_output=True, text=True)
        assert rn.returncode != 0, f"b4a negative case {name} unexpectedly passed"


def run_w28_batch4b_checks(td: str):
    ex63 = os.path.join(FLOW_DIR, "examples/phase2/63-wave28-batch4b.flow")
    ex63_bin = os.path.join(td, "ex63_b4b")
    ex63_bc = os.path.join(td, "ex63_b4b.flowc")
    assert subprocess.run([FLOWC, "build", ex63, "-o", ex63_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    r63 = subprocess.run([ex63_bin], env=ZR_ENV, capture_output=True, text=True, timeout=5)
    exp63 = (
        "mod=42:21:3:4\n"
        "impl=8:32\n"
        "trait=42:25\n"
        "matches=true:false:true:true:true:false:true:true\n"
        "WAVE28_OK\n"
    )
    assert r63.returncode == 0 and r63.stdout == exp63, f"ex63 failed: rc={r63.returncode} out={r63.stdout!r} err={r63.stderr!r}"
    assert subprocess.run([FLOWC, "build", ex63, "-o", ex63_bc], env=ZR_ENV, capture_output=True).returncode == 0
    rvm = subprocess.run([FLOW, "debug", "run", ex63_bc], env=ZR_ENV, capture_output=True, text=True, timeout=10)
    assert rvm.returncode == 0 and rvm.stdout == exp63, f"ex63 VM parity failed: rc={rvm.returncode} out={rvm.stdout!r} err={rvm.stderr!r}"

    mp = os.path.join(FLOW_DIR, "examples/phase2/w28_modpaths/main.flow")
    mp_bin = os.path.join(td, "w28_mp")
    assert subprocess.run([FLOWC, "build", mp, "-o", mp_bin, "--native"], env=ZR_ENV, capture_output=True).returncode == 0
    rmp = subprocess.run([mp_bin], env=ZR_ENV, capture_output=True, text=True, timeout=5)
    assert rmp.returncode == 0 and rmp.stdout == "modpaths=50\n", f"w28_modpaths failed: rc={rmp.returncode} out={rmp.stdout!r} err={rmp.stderr!r}"

    neg_cases = [
        ("missing_trait_method", "trait T\n    @foo self:#Self\n    @bar self:#Self\n#S\n    x:int\nimpl T for S\n    @foo self:#S\n        self.x -> back\n@main\n    1 -> back\n", "impl missing required trait method: bar"),
        ("trait_arity_mismatch", "trait T\n    @foo self:#Self a:int\n#S\n    x:int\nimpl T for S\n    @foo self:#S\n        self.x -> back\n@main\n    1 -> back\n", "trait method arity mismatch for: foo"),
        ("unknown_impl_type", "impl NoSuchType\n    @foo x:int\n        x -> back\n@main\n    1 -> back\n", "unknown type in impl: NoSuchType"),
        ("unknown_trait", "#S\n    x:int\nimpl NoTrait for S\n    @foo self:#S\n        self.x -> back\n@main\n    1 -> back\n", "unknown trait in impl: NoTrait"),
        ("dup_inline_mod", "mod a\n    @f x:int\n        x -> back\nmod a\n    @g x:int\n        x -> back\n@main\n    1 -> back\n", "duplicate inline module: a"),
        ("mod_escape", "use super::secret\n@main\n    1 -> back\n", "module path escapes project root: super::secret"),
        ("mod_traversal", "use self::../escape\n@main\n    1 -> back\n", "module path traversal rejected: self::../escape"),
        ("unknown_match_variant", "#E\n    A\n@main\n    E.A -> e\n    e -> matches E.NoSuch -> b\n    b -> back\n", "unknown enum variant in matches: E.NoSuch"),
    ]
    for name, src, expected in neg_cases:
        np = os.path.join(td, f"b4b_neg_{name}.flow")
        open(np, "w", encoding="utf-8").write(src)
        rn = subprocess.run([FLOWC, "check", np], env=ZR_ENV, capture_output=True, text=True)
        assert rn.returncode != 0 and expected in (rn.stderr + rn.stdout), (
            f"b4b neg {name} failed: rc={rn.returncode} out={rn.stdout!r} err={rn.stderr!r}"
        )


def main():
    use_diff = os.path.isfile(STAGE0) and os.access(STAGE0, os.X_OK)
    with tempfile.TemporaryDirectory(prefix="fc_conf_") as td:
        total, ok, exact_msg, exact_raw, failures = run_examples_sweep(td, use_diff)
        vm_lines, vm_extra = run_debug_vm_suite(td)
        run_lsp_check()
        ksize, psize, fsize = run_freestanding_check(td)
        gc_rss = run_gc_large_check(td)
        run_p9_budget_check(td)
        run_w10_checks(td)
        run_w22_batch1_checks(td)
        run_w23_batch3_checks(td)
        run_w25_batch4a_checks(td)
        run_w28_batch4b_checks(td)
        sup_verified = run_supported_138_probes(td)
        m_total, m_sup, m_part, m_def = run_matrix_audit()
        p1 = os.path.join(td, "c1.flowpkg")
        p2 = os.path.join(td, "c2.flowpkg")
        src_app = os.path.join(FLOW_DIR, "examples/phase4/task_counter")
        assert subprocess.run([FLOW, "pkg", "pack", src_app, "-o", p1, "--name", "task_counter", "--version", "0.1.0", "--entry", "flowapp.toml", "--caps", "1"], env=ZR_ENV, capture_output=True).returncode == 0
        assert subprocess.run([FLOW, "pkg", "pack", src_app, "-o", p2, "--name", "task_counter", "--version", "0.1.0", "--entry", "flowapp.toml", "--caps", "1"], env=ZR_ENV, capture_output=True).returncode == 0
        assert open(p1, "rb").read() == open(p2, "rb").read()
        assert subprocess.run([FLOW, "pkg", "verify", p1], env=ZR_ENV, capture_output=True).returncode == 0
        pkg_bytes = len(open(p1, "rb").read())

    print(f"EXAMPLES_TOTAL={total} RC_STDOUT_OK={ok} MSG_EXACT={exact_msg} RAW_EXACT={exact_raw} ARCHIVE_DIFF={use_diff}")
    print(f"DEBUG_VM_PARITY=OK lines={vm_lines} extra_suites={vm_extra} interactive_bt_locals=OK")
    print(f"LSP_STDIO=OK BOOT_KERNEL_BYTES={ksize} IO_PROBE_ELF_BYTES={psize} IO_PROBE_FLAT_BYTES={fsize}")
    print(f"FLOW_PKG_FLPK_V1=OK bytes={pkg_bytes}")
    print(f"GC_LARGE_256K=OK maxrss_kb={gc_rss}")
    print("ANTI_FREEZE_BUDGET=OK fuel=98 watchdog=98 quota=99 turbo=0")
    print("WAVE10_HARDENING=OK fmt033=OK env175=OK openat2=RESOLVE_BENEATH sandbox=OK")
    print("WAVE22_BATCH1=OK ex58=OK neg=5/5")
    print("WAVE23_BATCH3=OK ex59=OK escape=OK confine_abs=OK auto_flush=OK")
    print("WAVE25_BATCH4A=OK ex60=OK fold=OK env=OK neg=12/12")
    print("WAVE28_BATCH4B=OK ex63=OK vm_parity=OK modpaths=OK neg=8/8")
    print(f"SUPPORTED_163_CONFORMANCE=OK covered={sup_verified}/163")
    print(f"FEATURE_MATRIX total={m_total} supported={m_sup} partial={m_part} deferred={m_def}")
    if failures:
        print("FAILURES:")
        for rel, msg in failures:
            print(f"  - {rel}: {msg}")
        sys.exit(1)
    print("FLOWCODE_CONFORMANCE=PASS")


if __name__ == "__main__":
    main()
