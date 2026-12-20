"""Chạy solver qua dòng lệnh như khi chấm thi, rồi kiểm kết quả.

Dùng: python tests/e2e_cli.py <input.json> [--time-limit 30]
"""

import argparse
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from solver.checker import validate  # noqa: E402

WALL_LIMIT_S = 120  # giới hạn thời gian mỗi test của đề


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--time-limit", type=float, default=30)
    args = parser.parse_args()
    source = args.input.resolve()
    instance = json.loads(source.read_text(encoding="utf-8"))

    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "placements.json"
        started = time.monotonic()
        subprocess.run(
            [sys.executable, "-m", "solver.cli", str(source), str(output), "--time-limit", str(args.time_limit)],
            cwd=BACKEND,
            check=True,
            timeout=WALL_LIMIT_S,
        )
        elapsed = time.monotonic() - started
        rows = json.loads(output.read_text(encoding="utf-8"))["placements"]

    report = validate(instance, rows)
    print(f"{args.input.name}: n={report['n']}, {len(rows)} mảnh, {elapsed:.1f} s, valid={report['valid']}")
    if not report["valid"] or report["n"] < 1:
        sys.exit(f"Kết quả không đạt: {report['errors'][:5]}")


if __name__ == "__main__":
    main()
