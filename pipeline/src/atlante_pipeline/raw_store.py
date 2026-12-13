"""Archivio immutabile dei file originali scaricati dalle fonti.

Layout: data/raw/<source_id>/<snapshot>/<file> + manifest.jsonl (append-only)
Un file già presente non viene riscaricato: lo snapshot è riproducibile e la
pipeline può ripartire da dove si era fermata.
"""

from __future__ import annotations

import hashlib
import subprocess
import json
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
RAW_ROOT = REPO_ROOT / "data" / "raw"
USER_AGENT = "atlante-lavoro-italiano/0.1 (open data research)"


@dataclass
class Snapshot:
    source_id: str
    snapshot: str

    @property
    def dir(self) -> Path:
        return RAW_ROOT / self.source_id / self.snapshot

    @property
    def manifest_path(self) -> Path:
        return self.dir / "manifest.jsonl"

    def manifest(self) -> dict[str, dict]:
        """name -> {url, sha256, bytes, retrieved_at}"""
        if not self.manifest_path.exists():
            return {}
        out = {}
        for line in self.manifest_path.read_text().splitlines():
            rec = json.loads(line)
            out[rec["name"]] = rec
        return out

    @property
    def complete(self) -> bool:
        """Lo snapshot è chiuso: l'acquisizione è terminata e non cambierà più."""
        return (self.dir / "COMPLETE").exists()

    def mark_complete(self) -> None:
        n = len(self.manifest())
        (self.dir / "COMPLETE").write_text(f"{n} file\n")

    def path(self, name: str) -> Path:
        return self.dir / name

    def has(self, name: str) -> bool:
        return self.path(name).exists()

    def fetch(
        self,
        client: object | None,
        name: str,
        url: str,
        headers: dict | None = None,
        retries: int = 4,
    ) -> Path:
        """Scarica url in name (se non già presente) e lo registra nel manifest.

        Usa curl: alcune fonti (api.inapp.org dietro Cloudflare) rifiutano l'impronta
        TLS dei client Python ma accettano curl con il nostro User-Agent dichiarato.
        """
        target = self.path(name)
        if target.exists():
            return target
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(target.suffix + ".part")
        cmd = ["curl", "-sS", "-L", "--fail", "--max-time", "180", "-A", USER_AGENT, "-o", str(tmp)]
        for k, v in (headers or {}).items():
            cmd += ["-H", f"{k}: {v}"]
        cmd.append(url)
        last = ""
        for attempt in range(retries):
            p = subprocess.run(cmd, capture_output=True, text=True)
            if p.returncode == 0:
                break
            last = p.stderr.strip()
            time.sleep(2**attempt)
        else:
            tmp.unlink(missing_ok=True)
            raise RuntimeError(f"download fallito {url}: {last}")
        body = tmp.read_bytes()
        tmp.rename(target)
        rec = {
            "name": name,
            "url": url,
            "sha256": hashlib.sha256(body).hexdigest(),
            "bytes": len(body),
            "retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        with self.manifest_path.open("a") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        return target


def latest_snapshot(source_id: str) -> Snapshot:
    d = RAW_ROOT / source_id
    snaps = sorted(p.name for p in d.iterdir() if p.is_dir()) if d.exists() else []
    if not snaps:
        raise FileNotFoundError(f"nessuno snapshot per {source_id}: eseguire acquire")
    return Snapshot(source_id, snaps[-1])


def new_client() -> None:
    """Segnaposto: i download passano da curl (vedi Snapshot.fetch)."""
    return None


def today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")
