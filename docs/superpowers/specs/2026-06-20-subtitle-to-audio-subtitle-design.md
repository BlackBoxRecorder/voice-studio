# 音频转字幕 — 字幕 Tab 增强设计

## 概述

将现有「字幕对齐」Tab 增强为「音频转字幕」，支持纯音频上传后自动生成识别文本与 SRT 字幕，并在结果区通过 Tab 切换展示纯文本和 SRT 字幕两种视图。保留参考文案对齐能力但改为可选折叠区（默认收起）。

---

## 一、页面布局

### 当前布局（字幕对齐）
- 两列并排：音频上传 | 参考文案上传
- 操作区：按钮 + 状态 + 说话人分离
- 结果区：仅 SRT 预览 + 下载

### 新布局（音频转字幕）
- **音频上传区**：全宽、突出，作为页面核心入口
- **参考文案区（可选）**：折叠面板，默认收起，标题旁标注「可选」
- **操作区**：按钮 + 实时状态文字 + 说话人分离（保留现有逻辑）
- **结果区**：顶部双 Tab 切换「纯文本」「SRT 字幕」
  - 纯文本 Tab：渲染 plain_text，提供一键复制按钮
  - SRT 字幕 Tab：解析 SRT 渲染预览，提供下载按钮

---

## 二、数据流

```
用户选择音频文件
  │
  ▼
[可选] 展开折叠区 → 上传参考文案
  │
  ▼
点击「开始生成字幕」
  │
  ▼
POST /api/subtitle/align  ← 进度文字实时更新
  │
  ▼
成功 → { srt_content, plain_text, segments }
  │
  ├──→ 「纯文本」Tab：渲染 plain_text，[一键复制]
  │
  └──→ 「SRT字幕」Tab：解析 srt_content 预览，[下载 SRT]
```

---

## 三、API 设计

### 复用接口

`POST /api/subtitle/align` — 接口不变，仅响应新增字段。

### 请求（不变）

```
FormData {
  audio: File,
  text_lines?: string,    // 可选
  diarization?: string,   // "true" | "false"
  speaker_first?: string,
  speaker_second?: string
}
```

### 响应（新增 plain_text）

```json
{
  "success": true,
  "srt_content": "1\n00:00:00,000 --> ...",
  "segments": [{"index": 1, "start_ms": 0, "end_ms": 2000, "text": "你好"}],
  "plain_text": "你好，这是第一句。\n这是第二句。",
  "error": null
}
```

`plain_text` 由后端从 `segments` 的 `text` 字段按序拼接（句间换行符分隔）生成。

---

## 四、涉及文件

| 层 | 文件 | 改动类型 | 说明 |
|----|------|----------|------|
| 后端 | `app/models.py` | 改 | `AlignSrtResponse` 增加 `plain_text: str \| None = None` |
| 后端 | `app/routers/subtitle.py` | 改 | 响应构造时从 segments 提取 plain_text |
| 前端 | `frontend/src/types.ts` | 改 | `SubtitleAlignResult` 增加 `plain_text?: string` |
| 前端 | `frontend/src/App.tsx` | 改 | Tab 标签 `'字幕对齐'` → `'音频转字幕'` |
| 前端 | `frontend/src/components/TabBar.tsx` | 改 | 新增/修改 subtitle icon |
| 前端 | `frontend/src/features/subtitle/SubtitlePage.tsx` | 重构 | 布局改为单列音频上传 + 折叠参考文案 + 结果双 Tab |
| 前端 | `frontend/src/features/subtitle/SubtitlePreview.tsx` | 改 | 增加 Tab 切换逻辑 + 纯文本渲染子组件 |
| 前端 | `frontend/src/services/subtitle.ts` | 不变 | — |

---

## 五、错误处理

| 场景 | 处理方式 |
|------|----------|
| 未选音频点击生成 | toast：「请先选择音频文件」 |
| 文件格式不支持 | AudioUploader 内置校验，toast 提示支持格式 |
| 文件超过 100MB | AudioUploader 内置校验，toast 提示超限 |
| API 返回 error | toast 显示具体错误信息，状态文字变红 |
| 网络异常 / 超时 | catch → toast：「字幕生成失败: xxx」 |
| `plain_text` 为空 | 纯文本 Tab 显示空状态：「暂无文本内容」 |
| `srt_content` 为空 | SRT Tab 显示空状态 |

### 并发保护

- `isProcessing` 状态锁，处理中按钮 disabled，防止重复提交

---

## 六、遵循的现有模式

- Preact + TypeScript，函数组件 + hooks
- 页面结构：`SubtitlePage` 作为容器组件，子组件通过 props 通信
- API 层：`services/subtitle.ts` 封装 `apiPostForm` 调用
- Toast 通知：通过 `useAppContext().toast` 统一提示
- 错误处理：`try/catch` + toast.show
- 样式：Tailwind CSS utility classes

---

## 七、改动范围总结

- **后端**：2 个文件，总计约 5 行新增代码
- **前端**：6 个文件，核心改动在 `SubtitlePage.tsx`（布局重构）和 `SubtitlePreview.tsx`（Tab 切换）
- **不涉及**：新增路由、新增组件文件、构建配置、环境变量
