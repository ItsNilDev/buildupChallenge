from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import ai_client, db, file_parser
from .config import BASE_DIR, settings


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="BuildUp Challenge Starter API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=8000)
    system_prompt: str | None = None
    model: str | None = None


class TestAIRequest(BaseModel):
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "mode": "live" if settings.is_live_ai else "mock",
        "ai_base_url": settings.AI_BASE_URL,
        "ai_model": settings.AI_MODEL,
        "has_api_key": bool(settings.AI_API_KEY),
        "auto_fallback": settings.AUTO_FALLBACK_ON_ERROR,
        "db_path": str(settings.DB_PATH),
    }


@app.get("/api/chat/history")
async def chat_history() -> dict[str, Any]:
    return {"messages": db.get_messages(limit=60)}


@app.delete("/api/chat/history")
async def delete_chat_history() -> dict[str, Any]:
    db.clear_messages()
    return {"ok": True}


@app.post("/api/chat")
async def chat(req: ChatRequest) -> dict[str, Any]:
    history = db.get_messages(limit=12)
    messages = [{"role": m["role"], "content": m["content"]} for m in history]
    messages.append({"role": "user", "content": req.message})

    db.save_message("user", req.message, mode="user")
    result = await ai_client.chat_completion(
        messages=messages,
        system_prompt=req.system_prompt or ai_client.DEFAULT_SYSTEM_PROMPT,
        model=req.model,
    )
    db.save_message("assistant", result["reply"], mode=result["mode"])
    return result


@app.post("/api/analyze-file")
async def analyze_file(
    file: UploadFile = File(...),
    instruction: str = Form(
        default="این فایل را به صورت دقیق تحلیل کن و نکات کلیدی، ریسک‌ها و پیشنهادهای عملی را به فارسی برگردان."
    ),
) -> dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="فایل ارسالی خالی است.")
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="حداکثر حجم مجاز فایل ۱۵ مگابایت است.")

    filename = file.filename or "uploaded_file"
    try:
        parsed = file_parser.parse_uploaded_file(filename, raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"خطا در خواندن فایل: {exc}") from exc

    result = await ai_client.analyze_parsed_file(
        filename=filename,
        parsed=parsed,
        instruction=instruction,
    )

    # Remove base64 blob before storing to SQLite
    stored_parsed = {k: v for k, v in parsed.items() if k != "data_url"}
    record_id = db.save_record(
        filename=filename,
        file_type=parsed.get("file_type", "unknown"),
        summary=result["analysis"]["summary"],
        payload={"parsed": stored_parsed, "analysis": result["analysis"]},
        mode=result["mode"],
    )

    return {
        "id": record_id,
        "filename": filename,
        "file_type": parsed.get("file_type"),
        "parsed": stored_parsed,
        "analysis": result["analysis"],
        "mode": result["mode"],
        "model": result["model"],
        "latency_ms": result["latency_ms"],
        "fallback_reason": result["fallback_reason"],
    }


@app.get("/api/records")
async def list_records() -> dict[str, Any]:
    return {"records": db.get_records(limit=25)}


@app.post("/api/settings/test-ai")
async def test_ai(req: TestAIRequest) -> dict[str, Any]:
    return await ai_client.test_connection(
        api_key=req.api_key,
        base_url=req.base_url,
        model=req.model,
    )


# Serve built frontend automatically when available (great for single-URL tunnel/demo!)
FRONTEND_DIST = (BASE_DIR.parent / "frontend" / "dist").resolve()
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
