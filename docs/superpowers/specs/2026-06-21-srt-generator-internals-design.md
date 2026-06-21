# srt_generator.py 字幕生成内部机制详解

## 一、概述

`app/services/srt_generator.py` 是字幕对齐功能的后端核心，负责将 Fun-ASR 异步转写返回的 JSON 结果转换为标准 SRT 字幕格式。它由 `app/routers/subtitle.py` 中的 `/api/subtitle/align` 路由在获取到转写结果后调用，是整个字幕生成流水线的最后一道工序。

**输入**：Fun-ASR 转写结果 dict（含 `transcripts[].sentences[]`，每个句子有 `begin_time` / `end_time` / `text` / `speaker_id`），以及可选的用户参考文本行、说话人分离参数。

**输出**：`(srt_content: str, segments: list[dict])` —— SRT 格式字符串供前端预览下载，分段列表用于提取纯文本视图。

该文件约 410 行，按功能可分为五个区块：核心入口、句子提取、分段策略、说话人分离后处理、SRT 格式化。

---

## 二、核心入口 `generate_srt_from_funasr`

```python
def generate_srt_from_funasr(
    result: dict,
    text_lines: list[str] | None = None,
    diarization: bool = False,
    speaker_first: str | None = None,
    speaker_second: str | None = None,
) -> tuple[str, list[dict]]:
```

该函数是唯一对外暴露的公共接口，内部执行一条五步流水线：

```
1. _extract_sentences(result)        → sentences[]
2. segment_by_lines / _words_to_segments / _sentences_to_segments  → segments[]
3. _merge_same_speaker + _replace_speaker_names (可选)  → segments[]
4. _postprocess_segments             → segments[]
5. _segments_to_srt                  → srt_content
```

每一步都有提前返回保护：若步骤 1 提取不到任何句子，直接返回空结果；若步骤 2 未生成任何分段，同样返回空。步骤 3（说话人分离）仅在 `diarization=True` 时执行。

两个配置常量在此路径中被使用：
- `SRT_FALLBACK_DURATION_MS = 2000`（在 `_postprocess_segments` 中作为缺省持续时长）
- `SRT_CHAR_DURATION_ESTIMATE_MS = 60`（在 `segment_by_lines` 匹配失败时用于估算）

---

## 三、分段策略（核心）

分段策略是该模块最复杂的部分，采用**三级降级链**，从精度最高到兜底依次尝试。

### 3.1 句子提取 `_extract_sentences`

```python
def _extract_sentences(result: dict) -> list[dict]:
```

将 Fun-ASR 返回的嵌套 JSON 结构拍平为统一格式。Fun-ASR 原始结构为：

```
{"transcripts": [{"sentences": [{begin_time, end_time, text, speaker_id}]}]}
```

该函数遍历所有 transcript 的所有 sentence，过滤掉空文本后，输出统一格式的句子列表：

```python
{"begin_time": float_s, "end_time": float_s, "text": str, "speaker_id": int|None}
```

时间戳处理使用 `_safe_float()` 安全转换：若 `end_time` 缺失则默认为 `begin_time + 2.0` 秒作为兜底。

### 3.2 有参考文本时：`segment_by_lines`（字符级子串匹配）

当用户在「参考文案」区域提供了文本行后，系统会调用 `segment_by_lines` 将每一行映射到 ASR 句子的时间戳。这是整个文件中最精密的算法。

**为什么用字符级匹配而非词级？**
ASR 引擎常将上一句结尾的词与下一句开头的词合并为一个 token（即"粘连词"），例如 "今天天气很好我们明天见" 中 "好" 和 "我们" 可能属于同一个 ASR 句子。词级匹配会因找不到完整词而失败，字符级子串查找能跨越这种边界。

**算法分三步：**

#### 步骤 1：构建字符→句子索引映射

```python
char_to_sentence: list[int] = []
for si, s in enumerate(sentences):
    word_clean = _CLEAN_PATTERN.sub("", s.get("text", "").lower())
    for _ in word_clean:
        char_to_sentence.append(si)
```

将所有 ASR 句子文本经归一化（去标点、转小写）后拼接，对归一化后的每个字符记录它属于哪个句子索引（`si`）。同时拼接出完整的归一化文本 `asr_normalized`，用于后续子串查找。

若归一化后为空（例如 ASR 返回的全部是非字母数字字符），则立即回退到 `_words_to_segments`（间隔分组）。

#### 步骤 2：逐行子串匹配

```python
for line in text_lines:
    line_norm = _CLEAN_PATTERN.sub("", line.lower())
    pos = asr_normalized.find(line_norm, search_start)
```

将用户的每一行文本同样归一化后，在 `asr_normalized` 中从上次匹配位置 `search_start` 开始向前查找。使用 `str.find()` 做子串搜索，参数 `search_start` 确保各行按序匹配、不会回溯到已匹配区域。

**匹配成功时：**
- `start_si = char_to_sentence[pos]` —— 找到该行首字符对应的句子
- `end_si = char_to_sentence[pos + len(line_norm) - 1]` —— 找到末字符对应的句子
- `begin_time` 取自 `start_si` 句子的 `begin_time`
- `end_time` 取自 `end_si` 句子的 `end_time`
- `speaker_id` 在 `start_si` 到 `end_si` 范围内取第一个非 None 值

**匹配失败时（单行兜底）：**
若 `asr_normalized.find()` 返回 -1，说明该行文本在 ASR 结果中找不到对应内容。此时使用估算方案：

```python
estimated_ms = max(len(line_norm) * SRT_CHAR_DURATION_ESTIMATE_MS, 1000)
```

每字符按 60ms 估算时长，最低 1 秒，起止时间接续上一行的 `end_time`。这意味着即使部分行匹配失败，后续行仍会继续尝试匹配（不会中断整条流水线）。

#### 步骤 3：全局降级保护

```python
if not segments:
    return _words_to_segments(sentences)
```

若 `segment_by_lines` 循环结束后未生成任何分段，回退到 `_words_to_segments`。

### 3.3 无参考文本时：`_words_to_segments`（间隔分组）

```python
def _words_to_segments(sentences: list[dict]) -> list[dict]:
```

当用户未提供参考文本时使用。核心规则：若两个连续 ASR 句子之间的时间间隔超过 500ms，则将其切分为两个不同的字幕分段。

```python
MAX_GAP_MS = 500
if begin_ms - last_end > MAX_GAP_MS:
    groups.append(current_group)
    current_group = []
```

分组完成后，每组内的多条句子文本用空格拼接成一段字幕文本，起止时间分别取组首句子的 `begin_time` 和组末句子的 `end_time`。speaker_id 取组内第一个非 None 值。

### 3.4 终极降级：`_sentences_to_segments`（逐句转分段）

```python
def _sentences_to_segments(sentences: list[dict]) -> list[dict]:
```

直接将每个 ASR 句子转为一条字幕分段，时间戳从秒转换为毫秒。这是分段链的最后一环——当 `_words_to_segments` 也未产生结果时才会被调用（当前代码中 `_words_to_segments` 内部已有 guards，实际作为 `segment_by_lines` 的降级目标存在）。

### 3.5 降级链路总览

```
传入 sentences[]
  │
  ├── 有 text_lines？
  │     ├── 是 → segment_by_lines()
  │     │         ├── 全部行匹配成功 → 输出分段 ✓
  │     │         ├── 部分行匹配失败 → 失败行用估算兜底 ✓
  │     │         └── 整体无结果 → _words_to_segments()
  │     │                              ├── 产生分段 → 输出 ✓
  │     │                              └── 无结果 → _sentences_to_segments()
  │     └── 否 → _words_to_segments()
  │                ├── 产生分段 → 输出 ✓
  │                └── 无结果 → _sentences_to_segments()
  │
  └── 任何路径最终无分段 → 返回 ("", [])
```

---

## 四、说话人分离后处理

当 `diarization=True` 时，在分段生成之后、SRT 格式化之前执行两步后处理。

### 4.1 合并同说话人连续行 `_merge_same_speaker`

```python
def _merge_same_speaker(segments: list[dict]) -> list[dict]:
```

遍历分段列表，将相邻且 `speaker_id` 相同的分段合并为一条：`end_time` 取较晚者，`text` 用空格拼接。这避免了 SRT 中出现同一说话人连续两行字幕的冗余。

### 4.2 替换说话人名称 `_replace_speaker_names`

```python
def _replace_speaker_names(
    segments: list[dict],
    first: str | None,
    second: str | None,
) -> list[dict]:
```

将分段文本中的 speaker_id 替换为用户自定义名称。映射规则同时支持 0-based 和 1-based：

- speaker_id 为 `0` 或 `1` → 映射为 `first`（如未提供则保留默认 `[说话人1]`）
- speaker_id 为 `1` 或 `2` → 映射为 `second`（如未提供则保留默认 `[说话人2]`）

替换后的文本格式为 `[名称] 原文内容`。若 `first` 和 `second` 均未提供，函数直接返回原列表不做修改。

---

## 五、SRT 格式化与后处理

### 5.1 时间戳单调性保证 `_postprocess_segments`

```python
def _postprocess_segments(segments: list[dict]) -> list[dict]:
```

在分段生成完毕后，对所有分段做两项时间戳修正：

1. **end ≤ begin 修正**：若某段的 `end_time` 不大于 `begin_time`，将 `end_time` 设为 `begin_time + SRT_FALLBACK_DURATION_MS`（2000ms）
2. **相邻段不倒退修正**：若当前段 `begin_time` 小于前一段的 `end_time`，将 `begin_time` 拉齐到前一段的 `end_time`，并再次检查 end > begin

这两项修正确保生成的 SRT 时序单调递增，不会出现字幕闪烁或时间倒退，兼容各类播放器。

### 5.2 毫秒转 SRT 时间戳 `_format_srt_timestamp`

```python
def _format_srt_timestamp(ms: int) -> str:
```

将毫秒整数转换为 SRT 标准格式 `HH:MM:SS,mmm`：

```
hours = ms // 3600000
minutes = (ms % 3600000) // 60000
seconds = (ms % 60000) // 1000
milliseconds = ms % 1000
```

注意 SRT 格式使用逗号（`,`）作为毫秒分隔符，而非点号。

### 5.3 分段列表转 SRT 字符串 `_segments_to_srt`

```python
def _segments_to_srt(segments: list[dict]) -> str:
```

将分段列表格式化为标准 SRT 四行结构：

```
1
00:00:00,000 --> 00:00:02,500
第一句文本

2
00:00:02,500 --> 00:00:05,000
第二句文本

```

序号从 1 开始，每段之间以空行分隔。

---

## 六、配置常量与边界条件

### 6.1 配置常量（定义于 `app/config.py`）

| 常量 | 值 | 用途 |
|------|-----|------|
| `SRT_FALLBACK_DURATION_MS` | 2000 | end_time ≤ begin_time 时的默认字幕持续时长 |
| `SRT_CHAR_DURATION_ESTIMATE_MS` | 60 | 字符匹配失败时，每字符估算时长（ms），用于粗略计算字幕显示时间 |

### 6.2 归一化正则 `_CLEAN_PATTERN`

```python
_CLEAN_PATTERN = re.compile(
    r"[^\w\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]",
    re.UNICODE,
)
```

在字符级匹配中用于去除标点符号和空格，保留以下字符集：
- `\w`：Unicode 字母、数字、下划线
- `\u4e00-\u9fff`：中日韩统一表意文字（中文汉字）
- `\u3040-\u309f`：日文平假名
- `\u30a0-\u30ff`：日文片假名
- `\uac00-\ud7af`：韩文音节

归一化时将匹配到的字符全部删除（`sub("", ...)`），并转为小写。这确保中英文混排、标点差异不干扰子串查找。

### 6.3 `_safe_float` 安全转换

```python
def _safe_float(val: Any, default: float = 0.0) -> float:
```

统一处理 Fun-ASR 返回字段可能为 `None`、非数字字符串等异常值，保证下游时间戳计算不会因类型错误崩溃。

### 6.4 边界条件汇总

| 场景 | 处理方式 |
|------|----------|
| Fun-ASR 结果无有效句子 | `generate_srt_from_funasr` 返回 `("", [])` |
| 句子归一化后全部为空 | `segment_by_lines` 回退到 `_words_to_segments` |
| 用户文本行在 ASR 结果中找不到 | 单行用 `SRT_CHAR_DURATION_ESTIMATE_MS` 估算，不中断流程 |
| `segment_by_lines` 整体未产生分段 | 回退到 `_words_to_segments` |
| `end_time` 不大于 `begin_time` | `_postprocess_segments` 使用 fallback 时长修正 |
| 相邻段 begin_time 倒退 | `_postprocess_segments` 拉齐到前一段 end_time |
| 说话人分离参数均未提供 | `_replace_speaker_names` 直接返回原列表 |
| speaker_id 为 None | 不添加说话人标签前缀 |

---

## 七、调用链路（文件关系）

```
POST /api/subtitle/align          [subtitle.py]
  │
  ├── upload_to_oss()             [oss_service.py]
  ├── fun_asr.submit_task()       [dashscope/fun_asr.py]
  ├── fun_asr.wait_task()         [dashscope/fun_asr.py]
  ├── fun_asr.download_result()   [dashscope/fun_asr.py]
  │
  └── generate_srt_from_funasr()  [srt_generator.py]  ← 本文档主角
        ├── _extract_sentences()
        ├── segment_by_lines() / _words_to_segments() / _sentences_to_segments()
        ├── _merge_same_speaker() + _replace_speaker_names()
        ├── _postprocess_segments()
        └── _segments_to_srt()
```

该文件依赖的外部模块仅为 `app.config`（读取 `SRT_FALLBACK_DURATION_MS` 和 `SRT_CHAR_DURATION_ESTIMATE_MS` 两个常量），其他逻辑全部自包含，无外部 API 调用。
