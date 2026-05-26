"""FastAPI 应用入口"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import HOST, PORT, ALLOWED_ORIGINS, FILES_DIR, UPLOADS_DIR, STATIC_DIR, ALIGNMENT_API_KEY
from app.routers import asr, tts, voice_enroll, upload, ws_asr, subtitle

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 启动时确保目录存在
    FILES_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    STATIC_DIR.mkdir(parents=True, exist_ok=True)
    logger.info(f"Files directory: {FILES_DIR.absolute()}")
    logger.info(f"Uploads directory: {UPLOADS_DIR.absolute()}")

    # 检查字幕对齐功能必需的 API_KEY_302AI 环境变量
    if not ALIGNMENT_API_KEY:
        logger.error(
            "============================================================\n"
            "  [字幕对齐] 未配置 API_KEY_302AI 环境变量！\n"
            "  字幕对齐功能将不可用。\n"
            "  请获取 API Key: https://302.ai → 控制台 → API Key\n"
            "  设置方式: export API_KEY_302AI=your_api_key\n"
            "============================================================"
        )
    else:
        logger.info("API_KEY_302AI 已配置，字幕对齐功能可用")

    yield


app = FastAPI(
    title="DashScope Audio",
    description="语音转文字 / 文字转语音 / 声音克隆 / 生成字幕",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS
origins = ALLOWED_ORIGINS.split(",") if ALLOWED_ORIGINS != "*" else ["*"]
is_wildcard = origins == ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=not is_wildcard,  # 通配符时不允许凭证
    allow_methods=["GET", "POST", "PUT", "DELETE"] if is_wildcard else ["*"],
    allow_headers=["Content-Type", "Authorization"] if is_wildcard else ["*"],
)

# 注册路由
app.include_router(ws_asr.router)
app.include_router(asr.router)
app.include_router(tts.router)
app.include_router(voice_enroll.router)
app.include_router(upload.router)
app.include_router(subtitle.router)

# 确保挂载目录在模块加载时已存在（StaticFiles 初始化会检查目录）
FILES_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
STATIC_DIR.mkdir(parents=True, exist_ok=True)

# 挂载静态文件
app.mount("/files", StaticFiles(directory=str(FILES_DIR)), name="files")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
async def root():
    return FileResponse(str(STATIC_DIR / "index.html"))


def main():
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT)


if __name__ == "__main__":
    main()
