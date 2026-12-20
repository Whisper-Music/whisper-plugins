"""Сервер разделения на вокал и бит для плагина «Студия» (Whisper). Нейросеть — Demucs (htdemucs).

POST /split   тело — файл трека (mp3 и т. п.), в ответ один бинарный ответ:
              [4 байта: длина JSON, little-endian][JSON {"stems":[{"name":"vocal","size":N},{"name":"beat","size":N}]}][WAV вокала][WAV бита]
GET  /health  → {"ok": true}

Запуск:  pip install -r requirements.txt   (нужен ещё ffmpeg в PATH)
         STEMS_KEY=секрет uvicorn server:app --host 127.0.0.1 --port 8800
Наружу — только через HTTPS (nginx / Caddy), адрес прописывается в plugins/studio/plugin.json и config.js.
STEMS_KEY (необязательно) — общий ключ: плагин шлёт его в заголовке X-Stems-Key; без него сервер открыт всем, кто знает адрес.
STEMS_MODEL — модель Demucs (по умолчанию htdemucs); STEMS_DEVICE — cuda или cpu (по умолчанию как решит Demucs).
"""
import asyncio
import hmac
import json
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response

KEY = os.environ.get("STEMS_KEY", "")
MODEL = os.environ.get("STEMS_MODEL", "htdemucs")
DEVICE = os.environ.get("STEMS_DEVICE", "")
MAX_BYTES = 200 << 20
app = FastAPI()
gate = asyncio.Semaphore(1)          # одна нейросеть за раз: параллельные запросы ждут своей очереди


def pack(stems):
    """stems: [(name, bytes)] → один ответ: длина JSON, JSON, данные подряд"""
    meta = json.dumps({"stems": [{"name": n, "size": len(b)} for n, b in stems]}).encode()
    return struct.pack("<I", len(meta)) + meta + b"".join(b for _, b in stems)


def run_demucs(src: Path, out: Path):
    cmd = [sys.executable, "-m", "demucs", "--two-stems=vocals", "-n", MODEL, "-o", str(out), str(src)]
    if DEVICE:
        cmd += ["-d", DEVICE]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout)[-400:])
    d = out / MODEL / src.stem
    return (d / "vocals.wav").read_bytes(), (d / "no_vocals.wav").read_bytes()


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/split")
async def split(request: Request):
    if KEY and not hmac.compare_digest(request.headers.get("x-stems-key", ""), KEY):
        raise HTTPException(401, "key")
    data = await request.body()
    if not data or len(data) > MAX_BYTES:
        raise HTTPException(400, "empty or too large")
    async with gate:
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "track.audio"
            src.write_bytes(data)
            try:
                vocal, beat = await asyncio.to_thread(run_demucs, src, Path(tmp) / "out")
            except Exception as e:
                return JSONResponse({"error": str(e)}, status_code=500)
    return Response(pack([("vocal", vocal), ("beat", beat)]), media_type="application/octet-stream")
