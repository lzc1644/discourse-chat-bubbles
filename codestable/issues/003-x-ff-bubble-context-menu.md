---
kind: issue
title: 桌面右键气泡打开消息操作菜单
type: ff
status: closed
created: 2026-12-13
---

# 桌面右键气泡打开消息操作菜单

右键消息正文或气泡内边距，在鼠标旁展开这条消息的「更多」菜单。新增「复制文本」，其余操作由 Discourse 按权限提供。链接、图片、选中文字和聊天背景保留浏览器菜单。

- 改动：`javascripts/discourse/api-initializers/chat-bubbles.js` 接入原生菜单，独立于已读回执开关；`common/common.scss` 在右键菜单打开时隐藏悬停栏。
- 验证：主题 JS、Sass 编译及 ESLint 通过。用本地 Discourse Chat 测试频道在 Chromium、Firefox、WebKit 验证切换气泡、编辑权限、多选、Esc、点击外部关闭和悬停恢复；Chromium 实测剪贴板内容和手机长按菜单。
- codestable：无既有规格需更新。
