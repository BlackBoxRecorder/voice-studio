"""通用工具函数和装饰器"""

import asyncio
import logging
import re
from functools import wraps

from fastapi import HTTPException

logger = logging.getLogger(__name__)

# CJK 汉字 Unicode 范围（简体/繁体/日文/韩文汉字）
_CJK_RE = re.compile(
    r"[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff"
    r"\u2e80-\u2eff\u3000-\u303f\u31c0-\u31ef"
    r"\u2f00-\u2fdf\u2ff0-\u2fff"
    r"\ua000-\ua48f\ua490-\ua4cf"
    r"\uac00-\ud7af]"
)


def weighted_char_count(text: str) -> int:
    """加权字符计数：CJK 汉字 = 2，其他字符 = 1

    用于 instruction 参数的长度校验。
    """
    count = 0
    for ch in text:
        count += 2 if _CJK_RE.match(ch) else 1
    return count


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
