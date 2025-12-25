# 🌐 Web to Markdown Converter

> 一个轻量、高效的 Chrome 浏览器扩展，自动将网页内容转换为 Markdown 格式并保存到本地。

[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-green?logo=google-chrome)](https://chrome.google.com/webstore)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)](https://developer.chrome.com/docs/extensions/mv3/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

---

## ✨ 功能特性

### 🎯 核心功能

| 功能 | 说明 |
|------|------|
| **自动转换** | 访问支持网站时自动转换为 Markdown |
| **手动转换** | 点击弹窗按钮随时触发转换 |
| **智能提取** | 基于适配器模式精确提取页面主要内容 |
| **本地保存** | 使用 Chrome Downloads API 保存到本地 |
| **历史记录** | 保存最近 500 条转换记录，支持快速下载 |

### 🌍 支持平台

| 平台 | 状态 | 提取内容 |
|------|------|----------|
| **知乎** | ✅ 完美支持 | 标题、正文、作者、标签 |
| **CSDN** | ✅ 完美支持 | 标题、正文、作者、时间 |
| **微信公众号** | ✅ 完美支持 | 标题、正文、作者 |
| **掘金** | ✅ 完美支持 | 标题、正文、作者、标签 |
| **通用网站** | ✅ 基础支持 | 智能识别正文区域 |

### 🛠️ 转换选项

- ✅ 保留图片（Markdown 图片语法）
- ✅ 保留表格（GitHub Flavored Markdown）
- ✅ 保留代码块（带语言标识）
- ✅ 添加元数据（YAML Front Matter）

---

## 📥 安装方法

### 方式一：开发者模式安装（推荐）

```bash
# 1. 克隆或下载项目
git clone <repository-url>
cd web-to-markdown

# 2. 打开 Chrome 扩展管理页面
# 在地址栏输入: chrome://extensions/

# 3. 启用"开发者模式"
# 点击右上角的"开发者模式"开关

# 4. 加载扩展
# 点击"加载已解压的扩展程序"
# 选择web-to-markdown目录
```

### 方式二：打包安装

```bash
# 1. 在扩展管理页面点击"打包扩展程序"
# 2. 选择 web-to-markdown 目录
# 3. 生成 .crx 文件后拖入 Chrome 安装
```

---

## 📖 使用说明

### Popup 界面说明

```
┌─────────────────────────────────┐
│  🌐 Web to Markdown      ⚙️     │  ← 设置按钮
├─────────────────────────────────┤
│  📄 页面标题                    │  ← 当前页面信息
│     https://example.com         │
├─────────────────────────────────┤
│  ⏳ 检测中...                   │  ← 状态指示器
├─────────────────────────────────┤
│     [ 🔄 转换 ]                 │  ← 手动转换按钮
├─────────────────────────────────┤
│  📊 转换历史 (3)                │
│  • 示例文章标题                 │  ← 历史记录
│    zhihu.com • 5分钟前          │
│  • 另一篇文章                   │
│    juejin.cn • 1小时前          │
│                                │
│  [ 查看全部 → ]                │
└─────────────────────────────────┘
```

---

## ⚙️ 配置选项

### 通用设置

| 选项 | 默认值 | 说明 |
|------|--------|------|
| **自动转换** | 开启 | 页面加载后自动触发转换 |
| **保存路径** | 空 | 相对于下载目录的子路径 |
| **文件名模板** | `{domain}_{title}_{timestamp}.md` | 支持变量替换 |

### 文件名模板变量

| 变量 | 示例 | 说明 |
|------|------|------|
| `{domain}` | `zhihu.com` | 网站域名 |
| `{title}` | `文章标题` | 页面标题（已清洗非法字符） |
| `{timestamp}` | `20251225183045` | 转换时间戳 |

### 示例模板

```
{domain}_{title}_{timestamp}.md
  → zhihu.com_如何学习JavaScript_20251225183045.md

{title}.md
  → 如何学习JavaScript.md

archives/{domain}/{year}/{month}/{title}.md
  → archives/zhihu.com/2025/12/如何学习JavaScript.md
```

### 转换选项

| 选项 | 默认值 | 说明 |
|------|--------|------|
| **保留图片** | 开启 | 转换为 `![alt](src)` 格式 |
| **保留表格** | 开启 | 转换为 GFM 表格格式 |
| **添加元数据** | 开启 | 添加 YAML Front Matter |

元数据示例：
```yaml
---
title: "文章标题"
url: https://example.com/article
domain: example.com
convertedAt: 2025-12-25T18:30:45.123Z
---
```

---

## 🏗️ 项目结构

```
extension-fixed/
├── manifest.json              # Chrome 扩展配置（Manifest V3）
│
├── service-worker.js          # 后台服务工作线程
│   ├── OffscreenManager       # 离屏文档管理
│   ├── StorageManager         # Chrome Storage 封装
│   ├── FileManager            # 文件下载与路径管理
│   └── MessageHandler         # 消息路由处理
│
├── content-script.js          # 内容脚本
│   ├── BaseAdapter            # 适配器基类
│   ├── ZhihuAdapter           # 知乎适配器
│   ├── CSDNAdapter            # CSDN 适配器
│   ├── WeChatAdapter          # 微信公众号适配器
│   ├── JuejinAdapter          # 掘金适配器
│   ├── GenericAdapter         # 通用适配器
│   └── AdapterManager         # 适配器管理器
│
├── popup/                     # 弹窗界面
│   ├── popup.html
│   ├── popup.js
│   └── popup.css
│
├── options/                   # 设置页面
│   ├── options.html
│   ├── options.js
│   └── options.css
│
├── offscreen/                 # 离屏文档
│   ├── offscreen.html
│   └── offscreen.js           # TurndownService 封装
│
├── lib/                       # 第三方库
│   └── turndown.js            # HTML → Markdown 转换库
│
└── assets/icons/              # 图标资源
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    ├── icon64.png
    └── icon128.png
```

---

## 🔧 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| **Chrome Extension API** | Manifest V3 | 扩展核心功能 |
| **Turndown** | Latest | HTML 转 Markdown |
| **Chrome Storage API** | - | 配置与历史存储 |
| **Chrome Downloads API** | - | 文件下载 |
| **Offscreen Document** | - | DOM 操作与转换 |

---

## 🔑 权限说明

```json
{
  "permissions": [
    "storage",     // 存储配置和历史记录
    "tabs",        // 获取当前标签页信息
    "offscreen",   // 创建离屏文档用于转换
    "downloads"    // 文件下载到本地
  ],
  "host_permissions": [
    "<all_urls>"   // 所有网站注入 Content Script
  ]
}
```

**隐私承诺**：所有数据处理完全在本地进行，不涉及任何服务器通信。

---

### 构建与发布

```bash
# 1. 更新 manifest.json 中的版本号

# 2. 使用 Chrome Extension CLI 打包
# chrome://extensions/ → 打包扩展程序

# 3. 上传到 Chrome Web Store
# https://chrome.google.com/webstore/devconsole
```

---

## 📄 许可证

MIT License - 详见 [LICENSE](LICENSE) 文件

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

1. Fork 本项目
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

---

## 🙏 致谢

- [Turndown](https://github.com/mixmark-io/turndown) - 优秀的 HTML 转 Markdown 库
- [Chrome Extension Samples](https://github.com/GoogleChrome/chrome-extensions-samples) - 官方示例代码

---

**最后更新**: 2025-12-25
**版本**: 1.0.0
