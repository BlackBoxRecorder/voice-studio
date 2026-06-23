"""后台任务管理器

管理 SRT TTS 合成等长耗时异步任务的生命周期，支持：
- 任务创建、进度更新、结果查询
- 基于 asyncio.Task 的后台执行
- 过期任务自动清理
"""

import uuid
import asyncio
import logging
from dataclasses import dataclass, field
from enum import Enum
from datetime import datetime, timezone
from typing import Any

logger = logging.getLogger(__name__)


class TaskStatus(str, Enum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"


@dataclass
class TaskInfo:
    """单个任务的状态信息"""

    task_id: str
    status: TaskStatus = TaskStatus.PENDING
    progress: int = 0
    total_segments: int = 0
    result: dict[str, Any] | None = None
    error: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    _task: asyncio.Task | None = field(default=None, repr=False)


class TaskManager:
    """基于内存的异步任务管理器（线程安全由 GIL 保证）"""

    def __init__(self, ttl_seconds: int = 3600) -> None:
        self._tasks: dict[str, TaskInfo] = {}
        self._ttl = ttl_seconds

    # ---- 任务生命周期 ----

    def create(self, total_segments: int) -> TaskInfo:
        """创建新任务并返回 TaskInfo"""
        task_id = uuid.uuid4().hex[:12]
        info = TaskInfo(
            task_id=task_id,
            total_segments=total_segments,
        )
        self._tasks[task_id] = info
        logger.info(f"[TaskManager] 创建任务 {task_id}, 共 {total_segments} 个片段")
        return info

    def get(self, task_id: str) -> TaskInfo | None:
        """查询任务状态"""
        return self._tasks.get(task_id)

    def update_progress(self, task_id: str, done: int) -> None:
        """更新合成进度（每完成一个片段调用一次）"""
        info = self._tasks.get(task_id)
        if info is None:
            return
        info.progress = done
        if info.status == TaskStatus.PENDING:
            info.status = TaskStatus.PROCESSING

    def mark_succeeded(self, task_id: str, result: dict[str, Any]) -> None:
        """标记任务成功并保存结果"""
        info = self._tasks.get(task_id)
        if info is None:
            return
        info.status = TaskStatus.SUCCEEDED
        info.result = result
        info.progress = info.total_segments
        logger.info(f"[TaskManager] 任务 {task_id} 成功完成")

    def mark_failed(self, task_id: str, error: str) -> None:
        """标记任务失败并保存错误信息"""
        info = self._tasks.get(task_id)
        if info is None:
            return
        info.status = TaskStatus.FAILED
        info.error = error
        logger.error(f"[TaskManager] 任务 {task_id} 失败: {error}")

    # ---- 清理 ----

    def cleanup_expired(self) -> int:
        """清理已完成且超过 TTL 的任务，返回清理数量"""
        now = datetime.now(timezone.utc)
        expired = [
            tid
            for tid, info in self._tasks.items()
            if info.status in (TaskStatus.SUCCEEDED, TaskStatus.FAILED)
            and (now - info.created_at).total_seconds() > self._ttl
        ]
        for tid in expired:
            del self._tasks[tid]
        if expired:
            logger.info(f"[TaskManager] 清理 {len(expired)} 个过期任务")
        return len(expired)

    def active_count(self) -> int:
        """返回当前进行中的任务数"""
        return sum(
            1
            for info in self._tasks.values()
            if info.status in (TaskStatus.PENDING, TaskStatus.PROCESSING)
        )


# 模块级单例，供路由直接导入使用
task_manager = TaskManager()
