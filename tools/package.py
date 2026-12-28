from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "extension"
DIST = ROOT / "dist"
DIST.mkdir(exist_ok=True)


def main():
    manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    out = DIST / f"QuizSolver-{version}.zip"
    if out.exists():
        out.unlink()
    files = sorted(p for p in EXT.rglob("*") if p.is_file())
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in files:
            zf.write(path, path.relative_to(EXT).as_posix())
    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    (DIST / f"QuizSolver-{version}.zip.sha256").write_text(f"{digest}  {out.name}\n", encoding="utf-8")
    print(f"built {out} ({out.stat().st_size:,} bytes, {len(files)} files)")
    print("sha256", digest)


if __name__ == "__main__":
    main()
