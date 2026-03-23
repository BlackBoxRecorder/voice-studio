"""通用工具函数和装饰器"""

import asyncio
import logging
from functools import wraps

from fastapi import HTTPException

logger = logging.getLogger(__name__)


def handle_exceptions(operation_name: str = ""):
    """统一异常处理装饰器
    
    自动捕获异常并转换为合适的 HTTP 响应:
    - HTTPException: 直接重新抛出
    - ValueError: 转换为 400 Bad Request
    - 其他异常: 转换为 500 Internal Server Error 并记录堆栈
    
    Args:
        operation_name: 操作名称，用于错误消息。若为空则使用函数名
    """
    def decorator(func):
        @wraps(func)
        async def async_wrapper(*args, **kwargs):
            try:
                return await func(*args, **kwargs)
            except HTTPException:
                raise
            except ValueError as e:
                raise HTTPException(status_code=400, detail=str(e))
            except Exception as e:
                name = operation_name or func.__name__
                logger.exception(f"{name} failed")
                raise HTTPException(status_code=500, detail=f"{name} failed: {str(e)}")
        
        @wraps(func)
        def sync_wrapper(*args, **kwargs):
            try:
                return func(*args, **kwargs)
            except HTTPException:
                raise
            except ValueError as e:
                raise HTTPException(status_code=400, detail=str(e))
            except Exception as e:
                name = operation_name or func.__name__
                logger.exception(f"{name} failed")
                raise HTTPException(status_code=500, detail=f"{name} failed: {str(e)}")
        
        if asyncio.iscoroutinefunction(func):
            return async_wrapper
        return sync_wrapper
    return decorator
