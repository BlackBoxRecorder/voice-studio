# 音频转字幕 — 管线重构设计

## 概述

重构 `srt_generator.py` 字幕生成逻辑，将当前混乱的多重回退路径简化为两条独立分支：
- **无参考文本**：直接用 Fun-ASR sentence 生成 SRT，可选说话人分离 + 合并
- **有参考文本**：用 Fun-ASR word 级时间戳 + rapidfuzz 模糊匹配对齐用户文本行

前端新增「合并同一说话人句子」复选框，并处理参考文本与说话人分离的冲突。

---

## 一、后端：srt_generator.py 重构

### 1.1 当前问题

- `generate_srt_from_funasr` 内部有 3 层回退链：`_segment_by_word_index` → `_segment_by_sentence_index` → `_words_to_segments`
- 说话人合并 `_merge_same_speaker` 在所有分支后统一执行，当有 text_lines 时会打乱已匹配的分段边界
- 无参考文本时缺少对合并行为的控制（始终自动合并）

### 1.2 新架构：两条独立分支

```
generate_srt_from_funasr(result, text_lines, diarization, merge_speaker, ...)
  │
  ├─ text_lines 有值？
  │   YES → _align_by_reference_text(text_lines, sentences)
  │          │ 忽略 diarization / merge_speaker
  │          │ 走 postprocess + 格式化
  │          └─ 返回
  │
  └─ NO  → _sentences_to_segments(sentences)
            │ diarization=true？
            │   YES → merge_speaker=true？
            │            YES → _merge_same_speaker() + _replace_speaker_names()
            │            NO  → _replace_speaker_names()（仅加前缀，不合并）
            │   NO  → 保持原始 sentence 边界
            │ 走 postprocess + 格式化
            └─ 返回
```

### 1.3 移除的代码

| 函数 | 原因 |
|------|------|
| `segment_by_lines()` | 被 `_align_by_reference_text` 替代 |
| `_segment_by_sentence_index()` | 不再需要 sentence 级回退 |
| `_segment_by_word_index()` | 逻辑并入 `_align_by_reference_text` |
| `_words_to_segments()` | 无参考文本直接用 sentence 边界 |

### 1.4 新增：_align_by_reference_text()

```python
def _align_by_reference_text(
    text_lines: list[str],
    sentences: list[dict],
) -> list[dict]:
```

**流程：**

1. 展平所有 sentence 的 `words[]` → 统一 word 列表 `all_words`
2. 构建字符→word 索引映射 `char_to_word: list[int]`
3. 拼接归一化字符串 `asr_normalized`: 每个 word 的 text 去掉标点、转小写后拼接
4. 逐行处理 `text_lines`：
   - 归一化当前行 → `line_norm`
   - 用 `rapidfuzz.process.extractOne()` 在 `asr_normalized` 中以 `line_norm` 为 query 搜索最佳匹配子串（内部使用滑动窗口）
   - 匹配相似度 >= 阈值（建议 70%）→ 用 `char_to_word` 反查 word 级时间戳
   - 匹配失败 → 估算时间戳：`begin = 上一段 end`，`end = begin + len(line_norm) * SRT_CHAR_DURATION_ESTIMATE_MS`
5. 返回 segments 列表

**无 word 数据的降级：** 如果 `all_words` 为空，对每个 `text_line` 按字符数比例在音频总时长内分配估算时间戳（基于 `sentences[0].begin_time` 到 `sentences[-1].end_time`），并记录 warning 日志。

### 1.5 保留的代码

| 函数 | 说明 |
|------|------|
| `_extract_sentences()` | 不变 |
| `_sentences_to_segments()` | 不变 |
| `_merge_same_speaker()` | 不变，但仅在无 text_lines + merge_speaker=true 时调用 |
| `_replace_speaker_names()` | 不变 |
| `_postprocess_segments()` | 不变 |
| `_format_srt_timestamp()` | 不变 |
| `_segments_to_srt()` | 不变 |
| `_safe_float()` | 不变 |
| `_CLEAN_PATTERN` | 不变 |

### 1.6 函数签名变化

```python
# 旧
def generate_srt_from_funasr(
    result: dict,
    text_lines: list[str] | None = None,
    diarization: bool = False,
    speaker_first: str | None = None,
    speaker_second: str | None = None,
) -> tuple[str, list[dict]]:

# 新
def generate_srt_from_funasr(
    result: dict,
    text_lines: list[str] | None = None,
    diarization: bool = False,
    merge_speaker: bool = False,          # 新增
    speaker_first: str | None = None,
    speaker_second: str | None = None,
) -> tuple[str, list[dict]]:
```

---

## 二、后端：路由层改动 (subtitle.py)

### 2.1 新增参数

`POST /api/subtitle/align` 新增 form 参数：

| 参数 | 类型 | 默认 | 说明 |
|------|------|------|------|
| `merge_speaker` | `Form("false")` | false | 合并同一说话人连续句子（仅无参考文本时生效） |

### 2.2 冲突处理逻辑

```python
# 路由层负责参数协调
if lines and diarization:
    logger.warning("参考文本与说话人分离同时启用，已自动禁用说话人分离")
    diarization = False
    merge_speaker = False
```

理由：路由层负责参数协调和日志，generator 保持纯粹的数据转换职责。

---

## 三、依赖变更

`pyproject.toml` 新增：

```
"rapidfuzz>=3.0.0",
```

选型理由：`rapidfuzz` 是 C++ 实现的 fuzzy matching 库，速度远超 pure Python 方案，`partial_ratio` 天然支持滑动窗口子串匹配。

---

## 四、前端改动

### 4.1 SubtitlePage.tsx

**新增状态：**
```typescript
const [mergeSpeaker, setMergeSpeaker] = useState(false);
```

**新增 UI：** 在说话人分离展开区域内、说话人名称输入框下方，新增复选框：

```
[ ] 合并同一说话人的连续句子
```

仅在 `diarization=true` 时显示，默认不勾选。

**冲突 Toast：** 在 `handleAlign` 提交前：
```typescript
if (textLines.length > 0 && diarization) {
  toast.show("已上传参考文案，说话人分离将自动禁用");
}
```
提示后仍然提交（后端静默忽略），不阻断用户操作。

### 4.2 services/subtitle.ts

`alignSubtitle()` 新增 `mergeSpeaker` 参数：
```typescript
export async function alignSubtitle(
  audioFile: File,
  textLines?: string[],
  diarization?: boolean,
  mergeSpeaker?: boolean,        // 新增
  speakerFirst?: string,
  speakerSecond?: string,
): Promise<SubtitleAlignResult> {
  // ...
  if (mergeSpeaker) {
    formData.append("merge_speaker", "true");
  }
}
```

### 4.3 types.ts

无需改动（响应结构不变）。

---

## 五、错误处理

| 场景 | 处理 |
|------|------|
| Fun-ASR 无 word 数据 + 有 text_lines | Warning 日志，全部使用估算时间戳 |
| 单行模糊匹配相似度 < 阈值 | 估算时间戳回退 |
| 全部行匹配失败 | segments 全部使用估算时间戳 |
| 参考文本 + 说话人分离同时启用 | Toast 警告 + 后端静默禁用 |

---

## 六、涉及文件

| 层 | 文件 | 改动类型 |
|----|------|----------|
| 后端 | `app/services/srt_generator.py` | 重构 |
| 后端 | `app/routers/subtitle.py` | 改 |
| 后端 | `pyproject.toml` | 新增依赖 |
| 前端 | `frontend/src/features/subtitle/SubtitlePage.tsx` | 改 |
| 前端 | `frontend/src/services/subtitle.ts` | 改 |

---

## 七、模糊匹配阈值

建议模糊匹配相似度阈值设为 **70%**（`rapidfuzz.fuzz.partial_ratio` 返回值 0-100）。该阈值可在 `config.py` 中定义为常量：

```python
SRT_FUZZY_MATCH_THRESHOLD = 70
```
