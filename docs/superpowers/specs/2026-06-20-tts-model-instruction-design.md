# TTS 模型路由、语速参数与声音指令功能

## 概述

为文本转语音功能增加三项增强：
1. 根据音色类型自动选择模型：预设音色用 `cosyvoice-v3-flash`，自定义音色用 `cosyvoice-v3.5-flash`
2. 预设音色模式下增加语速（rate）滑块参数
3. 自定义音色模式下增加声音指令（instruction）输入，通过自然语言描述控制声音风格

## 决策记录

| 决策 | 结论 |
|------|------|
| 语速参数适用范围 | 仅在预设音色模式下显示 |
| instruction 参数适用范围 | 仅在自定义音色模式下显示 |
| 语速与 instruction 关系 | 互斥，不并存 |
| SRT 合成模式 | 预设音色透传 rate，自定义不支持 instruction |
| instruction UI 形式 | 输入框 + 小字提示 + 可折叠编写指南 |
| 实现方案 | 组件内联（方案 A），不新增独立组件 |

## 参数策略总览

| 维度 | 预设音色 (basic) | 自定义音色 (custom) |
|------|-----------------|---------------------|
| 模型 | `cosyvoice-v3-flash` | `cosyvoice-v3.5-flash` |
| 语速 (rate) | 滑块 0.5–2.0，默认 1.0 | 不显示 |
| 指令 (instruction) | 不显示 | 文本框 ≤100 字符 |
| SRT-basic 支持 | rate 透传 | — |
| SRT-custom 支持 | — | 不支持 instruction |

---

## 一、后端设计

### 1.1 模型层 (`app/models.py`)

`BasicSynthesisRequest` 增加 `rate` 字段，移除 `model` 字段（后端自动决策）：

```python
class BasicSynthesisRequest(BaseModel):
    text: str
    voice: str = "longanyang"
    rate: float = Field(default=1.0, ge=0.5, le=2.0)
```

`CustomVoiceSynthesisRequest` 增加 `instruction` 字段，同样移除 `target_model` 字段（后端自动决策）：

```python
class CustomVoiceSynthesisRequest(BaseModel):
    text: str
    voice_id: str
    instruction: str | None = Field(default=None, max_length=100)
```

`instruction` 的 `max_length=100` 按标准字符计数，pydantic 的 `max_length` 按 Python 字符串长度（`len()`），但此处 `len()` 可能小于实际加权字符数。因此路由层需额外做加权字符校验。

### 1.2 TTS 服务层 (`app/services/dashscope/cosyvoice_tts.py`)

`synthesize()` 增加 `instruction` 参数，通过 `**params` 透传给 SDK：

```python
def synthesize(
    text: str,
    voice: str,
    model: str = "cosyvoice-v3-flash",
    format: str = "mp3",
    sample_rate: int = 48000,
    volume: int = 50,
    rate: float = 1.0,
    pitch: float = 1.0,
    enable_ssml: bool = False,
    language_hints: list[str] | None = None,
    instruction: str | None = None,  # 新增
    **params,
) -> dict:
```

`synthesize_stream()` 同理增加 `instruction` 参数（SRT 合成走实时 API 时可能需要）。

### 1.3 路由层 (`app/routers/tts.py`)

**基础合成路由** — 传 rate，model 固定：

```python
@router.post("/basic-synthesis/")
@handle_exceptions("Basic synthesis")
def basic_synthesis(request: BasicSynthesisRequest):
    result = cosyvoice_tts.synthesize(
        text=request.text,
        voice=request.voice,
        model="cosyvoice-v3-flash",  # 固定
        rate=request.rate,            # 新增透传
    )
```

**自定义音色合成路由** — 传 instruction，加入字符计数校验：

```python
@router.post("/custom-voice-synthesis/")
@handle_exceptions("Custom voice synthesis")
def custom_voice_synthesis(request: CustomVoiceSynthesisRequest):
    # 加权字符数校验
    if request.instruction:
        weighted_len = weighted_char_count(request.instruction)
        if weighted_len > 100:
            return JSONResponse(
                content={"error": "指令文本超过 100 字符限制"},
                status_code=422,
            )

    result = cosyvoice_tts.synthesize(
        text=request.text,
        voice=request.voice_id,
        model="cosyvoice-v3.5-flash",           # 固定
        instruction=request.instruction or None,  # 新增透传
    )
```

**SRT 合成路由** — 增加 `rate` 表单参数：

```python
@router.post("/srt-synthesis/")
async def srt_synthesis(
    srt_file: UploadFile = File(...),
    voice_id: str = Form(...),
    voice_type: str = Form("basic"),
    rate: float = Form(1.0),  # 新增
):
    # ...
    audio_data, total_duration_ms, segments_count = await service.synthesize(
        srt_segments=srt_segments,
        voice_id=voice_id,
        voice_type=voice_type,
        rate=rate,  # 透传
    )
```

### 1.4 SRT TTS 服务 (`app/services/srt_tts_service.py`)

`synthesize()` 和 `_synthesize_segment()` 增加 `rate` 参数。模型映射更新：

```python
def _synthesize_segment(self, text, voice_id, voice_type, rate=1.0):
    if voice_type == "custom":
        model = "cosyvoice-v3.5-flash"  # 曾为 cosyvoice-v3-plus
    else:
        model = "cosyvoice-v3-flash"

    audio_data, _, _ = tts_realtime.synthesize(
        text=text,
        voice=voice_id,
        model=model,
        rate=rate,  # 仅 basic 模式生效
    )
```

### 1.5 加权字符计数工具 (`app/utils.py`)

新增函数，前后端各实现一份相同逻辑：

```python
import re

_CJK_RE = re.compile(
    r'[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff'
    r'\u2e80-\u2eff\u3000-\u303f\u31c0-\u31ef'
    r'\u2f00-\u2fdf\u2ff0-\u2fff'
    r'\ua000-\ua48f\ua490-\ua4cf'
    r'\uac00-\ud7af]'
)

def weighted_char_count(text: str) -> int:
    """加权字符计数：CJK 汉字 = 2，其他 = 1"""
    count = 0
    for ch in text:
        count += 2 if _CJK_RE.match(ch) else 1
    return count
```

---

## 二、前端设计

### 2.1 状态扩展 (`TtsPage.tsx`)

新增状态：

```typescript
const [rate, setRate] = useState(1.0);
const [instruction, setInstruction] = useState("");
```

### 2.2 参数区域布局

在 `VoiceSelector` 下方、内容区（`TextInput` / `SrtUploader`）上方，按 `voiceMode` 条件渲染：

**预设音色 — 语速滑块区域：**

```
┌ 语速调节 ─────────────────────────────────────┐
│ 慢  0.5x  [══════●═══════]  1.0x  2.0x  快    │
└────────────────────────────────────────────────┘
```

- 范围：0.5 – 2.0，步长 0.1，默认 1.0
- 使用 `<input type="range">` + 当前值标签
- 两端文字标注 "慢" / "快"

**自定义音色 — instruction 输入区域：**

```
┌ 声音指令（可选）───────────────────────────────┐
│ ┌──────────────────────────────────────────┐   │
│ │ (textarea, 3-4行)                       │   │
│ │ placeholder: 示例引导文字                │   │
│ └──────────────────────────────────────────┘   │
│                              25/100 字符       │
│ 通过自然语言描述声音风格，无需调整复杂参数      │
│ ▸ 编写指南                          [展开/收起]│
│   ┌ 折叠内容 ────────────────────────────┐     │
│   │ 核心原则：具体、多维、客观、原创、简洁│     │
│   │ 描述维度：性别/年龄/音调/语速/情感/特点│    │
│   │ 示例1-5...                          │     │
│   └──────────────────────────────────────┘     │
└────────────────────────────────────────────────┘
```

### 2.3 字符计数 (`frontend/src/utils.ts`)

前端实现与后端 `app/utils.py` 一致的加权计数逻辑：

```typescript
const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u2e80-\u2eff\u3000-\u303f\u31c0-\u31ef\u2f00-\u2fdf\u2ff0-\u2fff\ua000-\ua48f\ua490-\ua4cf\uac00-\ud7af]/;

export function weightedCharCount(text: string): number {
  let count = 0;
  for (const ch of text) {
    count += CJK_RE.test(ch) ? 2 : 1;
  }
  return count;
}
```

实时显示 "`{count}/100 字符`"，超出时变红。

### 2.4 API 服务层 (`frontend/src/services/tts.ts`)

```typescript
export async function synthesizeBasic(
  text: string,
  voice: string,
  rate: number = 1.0,
): Promise<TtsSynthesisResult> {
  return apiPost<TtsSynthesisResult>(API_ENDPOINTS.TTS_BASIC, {
    text,
    voice,
    rate,
  });
}

export async function synthesizeCustom(
  text: string,
  voiceId: string,
  instruction?: string,
): Promise<TtsSynthesisResult> {
  const body: Record<string, unknown> = { text, voice_id: voiceId };
  if (instruction) body.instruction = instruction;
  return apiPost<TtsSynthesisResult>(API_ENDPOINTS.TTS_CUSTOM, body);
}

export async function synthesizeFromSrt(
  srtFile: File,
  voiceId: string,
  voiceType: 'basic' | 'custom' = 'basic',
  rate: number = 1.0,
): Promise<SrtSynthesisResult> {
  const formData = new FormData();
  formData.append('srt_file', srtFile, srtFile.name);
  formData.append('voice_id', voiceId);
  formData.append('voice_type', voiceType);
  formData.append('rate', String(rate));
  return apiPostForm<SrtSynthesisResult>(
    API_ENDPOINTS.TTS_SRT_SYNTHESIS,
    formData,
  );
}
```

### 2.5 编写指南折叠内容

指南区域默认折叠，点击展开后显示：

**核心原则：**
- 具体而非模糊：用 "低沉"、"清脆"、"语速偏快"，避免 "好听"、"普通"
- 多维而非单一：组合性别、年龄、情感等多个维度
- 客观而非主观：聚焦声音的物理和感知特征
- 原创而非模仿：禁止模仿特定人物
- 简洁而非冗余：确保每个词都有明确作用

**描述维度：** 性别、年龄、音调、语速、情感、特点、用途

**示例：**
1. 年轻活泼的女性声音，语速较快，带有明显的上扬语调，适合介绍时尚产品
2. 沉稳的中年男性，语速缓慢，音色低沉有磁性，适合朗读新闻或纪录片解说
3. 温柔知性的女性，30 岁左右，语调平和，适合有声书朗读
4. 可爱的儿童声音，大约 8 岁女孩，说话略带稚气，适合动画角色配音
5. 标准播音风格：吐字清晰精准，字正腔圆

---

## 三、校验与错误处理

| 层级 | 场景 | 行为 |
|------|------|------|
| 前端 | instruction 超出 100 字符 | 字数统计变红，不阻止提交 |
| 前端 | 文本为空时提交 | toast "请输入文本"（现有逻辑） |
| 后端 | instruction 加权超出 100 | 返回 422 + error 信息 |
| 后端 | rate 超出 [0.5, 2.0] | pydantic Field 约束自动返回 422 |
| 后端 | instruction 为空字符串/纯空格 | 视为无指令，正常合成 |

---

## 四、涉及文件

### 修改文件

| 文件 | 改动内容 |
|------|---------|
| `app/models.py` | BasicSynthesisRequest 加 rate，移 model；CustomVoiceSynthesisRequest 加 instruction，target_model 默认改 cosyvoice-v3.5-flash |
| `app/routers/tts.py` | basic 路由传 rate；custom 路由加 instruction 校验；srt 路由加 rate Form 参数 |
| `app/services/dashscope/cosyvoice_tts.py` | synthesize() / synthesize_stream() 加 instruction 参数 |
| `app/services/srt_tts_service.py` | synthesize() 加 rate；model 映射 custom 改 cosyvoice-v3.5-flash |
| `app/utils.py` | 新增 weighted_char_count() |
| `frontend/src/features/tts/TtsPage.tsx` | 新增 rate/instruction 状态，条件渲染语速滑块和 instruction 输入区 |
| `frontend/src/services/tts.ts` | synthesizeBasic 加 rate；synthesizeCustom 加 instruction；synthesizeFromSrt 加 rate |
| `frontend/src/utils.ts` | 新增 weightedCharCount() |

### 不变文件

- `VoiceSelector.tsx`：无需修改
- `TextInput.tsx` / `SrtUploader.tsx`：无需修改
- `types.ts`：TtsSynthesisResult 响应格式不变

---

## 五、测试要点

1. **模型路由**：basic 请求使用 cosyvoice-v3-flash，custom 使用 cosyvoice-v3.5-flash
2. **语速参数**：预设音色下 rate 参数正确透传到 API
3. **instruction 校验**：加权字符计数正确，超限返回 422
4. **字符计数一致性**：前后端加权计数结果一致
5. **SRT 合成**：basic 模式 rate 透传，custom 模式无 instruction
6. **参数互斥**：切换 basic/custom 模式时，不相关参数不发送
