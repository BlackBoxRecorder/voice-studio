#!/bin/bash
# 一键启动前端构建 watch + Python 后端服务
# 按 Ctrl+C 可同时停止两个服务

set -e

echo "============================================"
echo "  Voice Studio 开发模式启动"
echo "  前端: esbuild --watch"
echo "  后端: uvicorn (FastAPI)"
echo "============================================"
echo ""

# 启动前端构建 watch
node frontend/build.js --watch &
FE_PID=$!
echo "[dev] 前端构建 watch 已启动 (PID: $FE_PID)"

# 启动 Python 后端
uv run python -m app.main &
BE_PID=$!
echo "[dev] Python 后端已启动 (PID: $BE_PID)"

echo ""
echo "按 Ctrl+C 停止所有服务..."

# 捕获退出信号，清理子进程
cleanup() {
    echo ""
    echo "[dev] 正在停止服务..."
    kill $FE_PID 2>/dev/null
    kill $BE_PID 2>/dev/null
    wait $FE_PID 2>/dev/null
    wait $BE_PID 2>/dev/null
    echo "[dev] 所有服务已停止。"
}
trap cleanup EXIT INT TERM

# 等待任意子进程退出
wait
