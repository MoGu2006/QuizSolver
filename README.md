# 截图速解（QuizSolver）

![Manifest V3](https://img.shields.io/badge/Chrome%20%2F%20Edge-Manifest%20V3-4A6FA5?style=flat-square)
![Version](https://img.shields.io/badge/Version-1.0.5-2E7D6B?style=flat-square)
![CI](https://img.shields.io/github/actions/workflow/status/MoGu2006/QuizSolver/ci.yml?style=flat-square&label=CI)
![License](https://img.shields.io/badge/License-MIT-5C6B73?style=flat-square)

**面向练习题与刷题复习页面的 Chrome / Edge Manifest V3 截图 AI 解题扩展：支持零成本复用 DeepSeek 网页版或接入自有视觉 API，支持按选项原文匹配填充、示范学习与可选自动下一题（永不自动交卷）。**

> ⚠️ **合规与使用声明**：本项目仅用于**个人日常刷题练习、错题解析学习以及 Chrome/Edge MV3 扩展与 DOM 自动化技术研究**，**严禁用于任何违反学校、课程或平台规定的正式考试**。AI 解析与匹配可能出错，请自行核验；扩展按设计**永远不会自动点击“提交作业 / 交卷”**。

---

## 核心亮点

1. **💸 免 API Key 零成本解题（复用 DeepSeek 网页版）**：默认复用当前浏览器已登录的 `chat.deepseek.com`，通过独立不抢焦点小窗与无定时器状态机完成截图上传与回答提取，无需购买 Token。
2. **🔌 支持任意 OpenAI 兼容视觉 API**：也可在设置页切换为自有 API Key 模式（默认适配 DeepSeek 视觉接口 `deepseek-flash`，亦支持自定义 Base URL 与其他视觉模型），并内置一键连接测试。
3. **✂️ 快捷键框选 + 智能识题面板**：默认建议 `Alt+L` 呼出截图选区（拖拽框选或按 `Enter` 自动识别当前题区域），Shadow DOM 独立侧边面板展示题型、答案、对应选项原文、简要解析与置信度，支持一键复制纯答案或填入页面。
4. **🎯 按选项原文匹配，不怕乱序 + 容错 JSON 修复**：使用文本归一化与 Dice 相似度匹配页面选项（不依赖固定字母顺序），单选/多选/判断均严格校验数量；内置容错 JSON 解析器，自动修复模型偶发未转义内层双引号导致的解析中断。
5. **🤖 可选示范学习 & 自动选择 / 自动下一题（默认关闭）**：先手动做 1～3 题示范交互结构，即可由扩展自动完成单步/连续选择与翻页；遇到最后一题、非选择题、匹配置信度不足或点击“停止”时立即中止，**绝不触发提交/交卷**。

---

## 30 秒安装

要求 Chromium 内核版本 `≥ 116`（适用于新版 Edge / Chrome）。

### 方式一：直接下载 Release 安装包（推荐普通用户）
1. 前往本仓库右侧 **[Releases](https://github.com/MoGu2006/QuizSolver/releases)** 下载最新 `QuizSolver-1.0.5.zip`，解压到本地固定目录（例如 `D:\Tools\QuizSolver`，解压后应直接看到 `manifest.json`）。
2. 在浏览器地址栏打开 `edge://extensions/`（Chrome 为 `chrome://extensions/`），开启 **开发人员模式**。
3. 点击 **加载解压缩的扩展**，选择解压后的文件夹即可。

### 方式二：从源码加载
1. 克隆本仓库：`git clone https://github.com/MoGu2006/QuizSolver.git`
2. 在扩展管理页开启 **开发人员模式** → **加载解压缩的扩展** → 选择仓库内的 `extension/` 目录。

> **快捷键提示**：可在 `edge://extensions/shortcuts` 或 `chrome://extensions/shortcuts` 自定义快捷键。默认建议 `Alt+L`（截图解题）与 `Alt+K`（显示/隐藏面板），以避开 Edge 自带 `Alt+Shift+S` 快捷键冲突。

---

## 使用方法

### 1. 基础模式：只截图看答案与解析（默认）
1. 在普通 `http/https` 题目页面按 `Alt+L`（或点击工具栏插件图标 → 截图解题）。
2. 鼠标拖拽框选题干与选项，或直接按 `Enter` 自动识别当前题区域（`Esc` 取消）。
3. 右侧面板返回答案与解析后，可按需点击 **填入页面** 或 **复制答案**（仅复制最终答案，不含解析）。
4. `Alt+K` 随时显示/隐藏面板；点击右上角 `×` 收起为悬浮球。

### 2. 可选模式：自动选择 / 示范学习 / 自动下一题
- **单步自动选择与下一题**：在扩展设置页按需开启（默认关闭，避免初次使用误触）。
- **示范学习连续练习**：在面板「自动答题（可选）」区点 **开始手动示范** → 手动选择本题并点击“下一题”（1～3 题）→ 点 **结束示范并自动执行**。运行中随时可点红色 **停止自动答题** 中止。

---

## 两种解题引擎

### A. DeepSeek 网页版（默认，免 API Key）
- 需提前在当前浏览器登录 `https://chat.deepseek.com/`。
- 解题时会复用一个不抢焦点的小型辅助窗口（保持可见以避免 Chromium 节流后台标签定时器），并在 Service Worker 中逐 tick 驱动无状态 DOM 桥。
- 注意：网页历史中会保留对应对话，可按需手动清理；若 DeepSeek 官网改版导致 DOM 选择器变动，可切换至 API 模式或更新 `extension/content/deepseek-web.js`。

### B. 自有 API Key / OpenAI 兼容视觉接口
在扩展设置页切换为“自有 API Key”并填写：

| 字段 | 默认值 | 说明 |
| :--- | :--- | :--- |
| API Base URL | `https://api.deepseek.com` | 扩展将请求 `<Base URL>/chat/completions` |
| 视觉模型 | `deepseek-flash` | 需为支持 OpenAI `image_url`（Base64）的视觉模型 |
| API Key | 空 | 仅存于浏览器本地 `chrome.storage.local`，不会写入日志 |

---

## 已验证 / 未验证边界

| 项目 | 状态 |
| :--- | :--- |
| Chromium 116+（Edge）加载未打包扩展、快捷键、Shadow DOM 面板 | 已验证 |
| DeepSeek 网页版登录态截图上传、容错 JSON 解析、单选/多选/判断 | 已验证 |
| 手动拖拽框选、`Enter` 自动识题、按原文防乱序匹配 | 已验证 |
| 智慧树内置页面适配器（`onlineexamh5new` / `wisdom-mooc` / `hiexam`） | 已验证（含示范学习与末题不提交保护） |
| 其他练习/答题站点 | 通过示范学习与通用启发式回退支持，未逐站实测 |
| 自有 API 模式链路 | 已通过本地 Mock 服务（`tests/mock_openai_server.py`）端到端验证；真实付费 Key 请填写后使用设置页“测试 API 连接”确认 |
| 自动提交作业 / 交卷 | **按设计不存在**，永远不会自动触发提交 |

---

## 隐私与权限说明

- **数据流向**：题目截图仅发送至你选择的解题方（本地浏览器登录的 `chat.deepseek.com` 或你自行配置的 API Base URL），扩展不包含任何第三方统计、广告或遥测上报。
- **凭据存储**：自有 API Key 仅保存在本机 `chrome.storage.local`，请勿分享导出的浏览器用户配置目录。
- **权限说明**：`activeTab` / `tabs` / `scripting` / `storage` 与 `<all_urls>` 仅用于任意网页截图、注入侧边面板、桥接 DeepSeek 网页及请求用户配置的自定义 API 地址。

---

## 架构、测试与本地打包

```text
QuizSolver/
├─ .github/workflows/ci.yml        # GitHub Actions 语法检查与单元测试
├─ extension/                      # Chrome / Edge MV3 扩展源码（可直接加载）
│  ├─ manifest.json
│  ├─ background.js                # Service Worker：快捷键、截图、API 与网页桥接调度
│  ├─ shared/common.js             # 设置归一化、Prompt 模板、容错 JSON 修复、选项匹配
│  ├─ content/
│  │  ├─ quiz.js & quiz.css        # Shadow DOM 面板、选区裁剪、页面适配器、示范与循环
│  │  └─ deepseek-web.js           # 无定时器 DOM 状态机桥接
│  ├─ popup/                       # 工具栏弹窗
│  ├─ options/                     # 设置页与 API 连接测试
│  └─ icons/
├─ tests/
│  ├─ common.test.js               # Node.js 单元测试
│  └─ mock_openai_server.py        # 本地 Mock OpenAI 兼容视觉服务（仅开发测试）
└─ tools/
   ├─ make_icons.py                # 图标生成脚本
   └─ package.py                   # 打包 extension/ 为 dist/QuizSolver-<ver>.zip
```

本地验证与打包命令：

```bash
# 运行单元测试（需 Node.js 18+）
node tests/common.test.js

# 检查所有 JS 文件语法
node --check extension/background.js
node --check extension/shared/common.js
node --check extension/content/quiz.js
node --check extension/content/deepseek-web.js

# 可选：打包扩展压缩包到 dist/
python tools/package.py
```

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
