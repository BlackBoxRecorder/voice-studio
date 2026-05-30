# SRT 字幕语音合成功能设计文档

## 概述

为 voice-studio 项目新增 SRT 字幕语音合成功能，允许用户上传 SRT 字幕文件，系统根据字幕时间戳合成语音，确保合成的音频时间轴与 SRT 文件精确匹配。

## 设计目标

1. **时间轴精确**：合成的音频严格遵循 SRT 时间戳
2. **音质保持**：保持原始 TTS 合成语速，不进行时间拉伸
3. **易于使用**：前端界面简洁，支持文件上传、预览和下载
4. **可扩展**：支持预设音色和自定义音色

## 技术方案

### 方案选择

采用 **pydub 音频处理库** 方案：
- 使用 pydub 处理音频拼接和静音插入
- 逐段调用 DashScope TTS API 合成语音
- 在片段间插入静音填充时间差
- 最终导出为 MP3 格式

### 技术栈

**后端**：
- FastAPI (Python 3.12+)
- pydub (音频处理)
- DashScope TTS API
- ffmpeg (系统依赖)

**前端**：
- Preact + TypeScript
- esbuild 构建工具

## 详细设计

### 1. 后端 API 路由设计

#### API 端点

```
POST /api/tts/srt-synthesis/
```

#### 请求格式

```
Content-Type: multipart/form-data

Fields:
- srt_file: File (SRT 字幕文件)
- voice_id: string (音色 ID)
- voice_type: string (音色类型: "basic" 或 "custom"，默认 "basic")
```

#### 响应格式

**成功响应**：
```json
{
  "success": true,
  "output_file": "/files/tts_srt_abc123.mp3",
  "total_duration_ms": 45000,
  "segments_count": 10,
  "detail": "合成完成"
}
```

**错误响应**：
```json
{
  "success": false,
  "error": "SRT 文件解析失败: 无效的时间戳格式"
}
```

#### 路由实现

在 `app/routers/tts.py` 中新增路由：

```python
@router.post("/srt-synthesis/")
async def srt_synthesis(
    srt_file: UploadFile = File(...),
    voice_id: str = Form(...),
    voice_type: str = Form("basic"),
):
    # 1. 读取并解析 SRT 文件
    # 2. 调用 SrtTtsService 合成语音
    # 3. 保存输出文件
    # 4. 返回结果
```

### 2. SRT 文件解析逻辑

#### 数据结构

创建新文件 `app/services/srt_parser.py`：

```python
from dataclasses import dataclass

@dataclass
class SrtSegment:
    """SRT 字幕片段"""
    index: int          # 序号
    start_ms: int       # 开始时间（毫秒）
    end_ms: int         # 结束时间（毫秒）
    text: str           # 文本内容
```

#### 解析函数

```python
def parse_srt(content: str) -> list[SrtSegment]:
    """解析 SRT 文件内容，返回片段列表
    
    Args:
        content: SRT 文件的文本内容
        
    Returns:
        SrtSegment 列表，按时间顺序排列
        
    Raises:
        ValueError: 当 SRT 格式无效时
    """
```

#### 解析逻辑

1. **按空行分割**：将 SRT 内容分割为多个块
2. **解析每个块**：
   - 第一行：序号（整数）
   - 第二行：时间戳（`HH:MM:SS,mmm --> HH:MM:SS,mmm`）
   - 后续行：文本内容
3. **时间戳转换**：将 `HH:MM:SS,mmm` 转换为毫秒整数
4. **验证**：
   - start < end
   - 相邻片段 start >= 上一个 end
   - 文本不为空

#### 错误处理

- 无效的时间戳格式
- 时间顺序错误
- 缺少必要字段
- 空文件或无有效片段

### 3. 时间轴同步算法

#### 核心算法

**目标**：确保最终音频的每个片段都精确匹配 SRT 时间戳。

**流程**：
```
for each segment in srt_segments:
    1. 合成该片段的语音音频
    2. 获取合成音频的实际时长 actual_duration
    3. 计算该片段的目标时长 target_duration = end_ms - start_ms
    4. 计算需要填充的静音时长 silence_duration = target_duration - actual_duration
    5. 如果 silence_duration > 0，在片段后追加静音
    6. 如果 silence_duration < 0，记录警告（语速过快，但不调整）
```

**片段间静音处理**：
```
segments_audio = []
for i, segment in enumerate(srt_segments):
    segment_audio = synthesize_segment(segment.text)
    
    # 计算当前片段结束时间与下一个片段开始时间的间隔
    if i < len(srt_segments) - 1:
        gap_ms = srt_segments[i+1].start_ms - segment.end_ms
    else:
        gap_ms = 0
    
    # 在片段后添加间隔静音
    if gap_ms > 0:
        segment_audio += silence(gap_ms)
    
    segments_audio.append(segment_audio)

# 拼接所有片段
final_audio = concatenate(segments_audio)
```

#### 时间轴对齐策略

**问题**：DashScope TTS 合成的语音时长可能与 SRT 时间戳不匹配。

**解决方案**：
1. **片段内填充**：如果合成语音比目标时长短，在片段末尾添加静音
2. **片段间间隔**：严格按 SRT 时间戳计算片段间的间隔，在间隔处插入静音
3. **不调整语速**：保持原始合成语速，避免音质损失

**边界情况处理**：
- 合成语音超过目标时长：记录警告，但不截断（保持完整性）
- 第一个片段开始时间 > 0：在开头添加静音
- 最后一个片段结束时间 < 总时长：在结尾添加静音

### 4. 前端界面集成方案

#### 界面布局

在现有的 TTS 页面（`frontend/src/features/tts/TtsPage.tsx`）中新增模式切换：

**模式选择**：
- 普通合成模式（现有功能）
- SRT 字幕合成模式（新功能）

**SRT 合成模式界面**：
```
┌─────────────────────────────────────────┐
│ [音色选择器] (复用现有 VoiceSelector)    │
├─────────────────────────────────────────┤
│ [SRT 文件上传区域]                       │
│ - 支持拖拽上传                           │
│ - 显示文件名和片段数量                    │
├─────────────────────────────────────────┤
│ [开始合成] 按钮                          │
│ [进度状态] 正在合成第 3/10 段...         │
├─────────────────────────────────────────┤
│ [音频播放器] (合成完成后显示)             │
│ [下载按钮]                               │
└─────────────────────────────────────────┘
```

#### 组件设计

**新增组件**：
1. `SrtUploader.tsx`：SRT 文件上传组件
2. 复用现有组件：
   - `VoiceSelector`：音色选择
   - `AudioVisualizer`：音频播放器（可选）

#### 状态管理

```typescript
interface SrtSynthesisState {
  srtFile: File | null;
  voiceId: string;
  voiceType: 'basic' | 'custom';
  isProcessing: boolean;
  progress: { current: number; total: number };
  result: {
    outputFile: string;
    totalDurationMs: number;
    segmentsCount: number;
  } | null;
  error: string | null;
}
```

#### API 调用

在 `frontend/src/services/tts.ts` 中新增：

```typescript
export async function synthesizeFromSrt(
  srtFile: File,
  voiceId: string,
  voiceType: 'basic' | 'custom' = 'basic',
): Promise<SrtSynthesisResult> {
  const formData = new FormData();
  formData.append('srt_file', srtFile);
  formData.append('voice_id', voiceId);
  formData.append('voice_type', voiceType);
  return apiPostForm<SrtSynthesisResult>(
    API_ENDPOINTS.TTS_SRT_SYNTHESIS,
    formData,
  );
}
```

#### 类型定义

在 `frontend/src/types.ts` 中新增：

```typescript
export interface SrtSynthesisResult {
  success: boolean;
  output_file?: string;
  total_duration_ms?: number;
  segments_count?: number;
  error?: string;
}
```

#### API 端点配置

在 `frontend/src/config.ts` 中新增：

```typescript
export const API_ENDPOINTS = {
  // ... 现有端点
  TTS_SRT_SYNTHESIS: '/api/tts/srt-synthesis/',
} as const;
```

### 5. 音频处理流程

#### 整体流程图

```
用户上传 SRT 文件
        ↓
解析 SRT 文件 → SrtSegment[]
        ↓
遍历每个片段:
    ├── 调用 DashScope TTS API 合成语音
    ├── 获取合成音频数据 (MP3)
    ├── 计算目标时长 (end_ms - start_ms)
    ├── 计算实际时长
    ├── 如果实际 < 目标: 追加静音填充
    └── 记录音频片段
        ↓
计算片段间间隔:
    ├── gap = next_segment.start - current_segment.end
    └── 在片段后追加间隔静音
        ↓
拼接所有音频片段 (pydub)
        ↓
导出为 MP3 文件
        ↓
返回文件路径给前端
```

#### 核心服务设计

创建新文件 `app/services/srt_tts_service.py`：

```python
from pydub import AudioSegment
from pydub.generators import Sine

class SrtTtsService:
    """SRT 字幕语音合成服务"""
    
    async def synthesize(
        self,
        srt_segments: list[SrtSegment],
        voice_id: str,
        voice_type: str,
    ) -> bytes:
        """合成 SRT 字幕为语音
        
        Args:
            srt_segments: SRT 片段列表
            voice_id: 音色 ID
            voice_type: 音色类型 (basic/custom)
            
        Returns:
            合成的 MP3 音频数据
        """
        audio_segments = []
        
        for i, segment in enumerate(srt_segments):
            # 1. 合成单个片段
            segment_audio = await self._synthesize_segment(
                segment.text, voice_id, voice_type
            )
            
            # 2. 填充静音到目标时长
            target_duration = segment.end_ms - segment.start_ms
            segment_audio = self._pad_to_duration(
                segment_audio, target_duration
            )
            
            # 3. 添加片段间间隔
            if i < len(srt_segments) - 1:
                gap_ms = srt_segments[i+1].start_ms - segment.end_ms
                if gap_ms > 0:
                    segment_audio += self._create_silence(gap_ms)
            
            audio_segments.append(segment_audio)
        
        # 4. 拼接所有片段
        final_audio = self._concatenate_segments(audio_segments)
        
        # 5. 导出为 MP3
        return self._export_mp3(final_audio)
    
    async def _synthesize_segment(
        self,
        text: str,
        voice_id: str,
        voice_type: str,
    ) -> AudioSegment:
        """合成单个文本片段"""
        # 调用现有的 TTS 合成逻辑
        # 返回 pydub AudioSegment
        pass
    
    def _pad_to_duration(
        self,
        audio: AudioSegment,
        target_duration_ms: int,
    ) -> AudioSegment:
        """填充静音到目标时长"""
        if len(audio) < target_duration_ms:
            silence_duration = target_duration_ms - len(audio)
            silence = self._create_silence(silence_duration)
            return audio + silence
        return audio
    
    def _create_silence(self, duration_ms: int) -> AudioSegment:
        """创建静音音频"""
        return AudioSegment.silent(duration=duration_ms)
    
    def _concatenate_segments(
        self,
        segments: list[AudioSegment],
    ) -> AudioSegment:
        """拼接多个音频片段"""
        if not segments:
            return AudioSegment.empty()
        
        result = segments[0]
        for segment in segments[1:]:
            result += segment
        return result
    
    def _export_mp3(self, audio: AudioSegment) -> bytes:
        """导出为 MP3 格式"""
        from io import BytesIO
        buffer = BytesIO()
        audio.export(buffer, format="mp3")
        return buffer.getvalue()
```

#### 依赖配置

**pyproject.toml** 新增依赖：
```toml
dependencies = [
    # ... 现有依赖
    "pydub>=0.25.1",
]
```

**系统依赖**：
- ffmpeg（pydub 需要）
- 安装方式：`brew install ffmpeg` (macOS)

#### 文件输出

- 输出目录：`files/`（复用现有的 FILES_DIR）
- 文件命名：`tts_srt_{uuid}.mp3`
- 返回路径：`/files/tts_srt_{uuid}.mp3`

## 文件结构变更

### 新增文件

1. `app/services/srt_parser.py`：SRT 文件解析服务
2. `app/services/srt_tts_service.py`：SRT TTS 合成服务
3. `frontend/src/features/tts/SrtUploader.tsx`：SRT 文件上传组件

### 修改文件

1. `app/routers/tts.py`：新增 `/api/tts/srt-synthesis/` 路由
2. `app/models.py`：新增 SRT 合成相关模型
3. `frontend/src/config.ts`：新增 API 端点
4. `frontend/src/types.ts`：新增类型定义
5. `frontend/src/services/tts.ts`：新增 SRT 合成 API 调用
6. `frontend/src/features/tts/TtsPage.tsx`：集成 SRT 合成功能
7. `pyproject.toml`：新增 pydub 依赖

## 实现步骤

### 阶段 1：后端核心功能

1. 创建 `app/services/srt_parser.py`，实现 SRT 解析
2. 创建 `app/services/srt_tts_service.py`，实现音频合成
3. 在 `app/routers/tts.py` 中新增路由
4. 在 `app/models.py` 中新增模型定义

### 阶段 2：前端界面

1. 创建 `frontend/src/features/tts/SrtUploader.tsx`
2. 修改 `frontend/src/features/tts/TtsPage.tsx`，集成 SRT 合成功能
3. 在 `frontend/src/config.ts` 中新增 API 端点
4. 在 `frontend/src/types.ts` 中新增类型定义
5. 在 `frontend/src/services/tts.ts` 中新增 API 调用

### 阶段 3：测试与优化

1. 测试 SRT 解析功能
2. 测试音频合成流程
3. 测试前端界面交互
4. 优化错误处理和用户体验

## 风险与缓解

### 风险 1：ffmpeg 依赖

**问题**：pydub 需要 ffmpeg 系统依赖，可能在某些环境不可用。

**缓解**：
- 在 README 中说明 ffmpeg 安装方法
- 提供错误提示，指导用户安装 ffmpeg
- 考虑提供降级方案（仅支持 WAV 格式）

### 风险 2：合成时长不匹配

**问题**：TTS 合成的语音时长可能与 SRT 时间戳不完全匹配。

**缓解**：
- 记录警告日志，但不中断处理
- 静音填充确保时间轴对齐
- 不调整语速，保持音质

### 风险 3：大文件处理

**问题**：大型 SRT 文件可能导致内存占用过高或处理时间过长。

**缓解**：
- 限制 SRT 文件大小（如 1MB）
- 显示进度条，提升用户体验
- 考虑异步处理长任务

## 成功标准

1. **功能完整性**：能够正确解析 SRT 文件并合成语音
2. **时间轴精确**：合成的音频时间轴与 SRT 时间戳匹配（误差 < 100ms）
3. **音质保持**：合成的语音音质与普通 TTS 合成一致
4. **用户体验**：界面简洁易用，支持文件上传、预览和下载
5. **错误处理**：能够正确处理各种错误情况并给出友好提示

## 参考资料

- pydub 文档：https://github.com/jiaaro/pydub
- DashScope TTS API：https://help.aliyun.com/zh/dashscope/
- SRT 格式规范：https://en.wikipedia.org/wiki/SubRip