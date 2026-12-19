---
kind: issue
title: 桌面聊天切换气泡与原生布局
type: ff
status: open
created: 2026-12-18
---

桌面频道右上角「气泡切换｜搜索｜收起」。默认气泡模式，点击切换到 Discourse 原生布局，再点恢复。浏览器记住选择；两种布局共用右键菜单和已读回执。手机端不跟随桌面偏好。

- 改动：`chat-bubbles.js` 注册工具栏按钮并恢复偏好；`chat-bubble-toggle.gjs` 切换布局；`common/common.scss` 分离气泡与通用样式；`locales/en.yml`、`locales/zh_CN.yml` 提供提示。
- 验证：Discourse 主题编译、Sass、ESLint（GJS 使用宿主解析器）通过。Chromium、Firefox、WebKit 样例运行编译后的切换逻辑，验证切换、刷新恢复、两种布局右键操作和移动端隔离。开发站有 8 项待迁移，尚未在实际频道验证工具栏和回执。
- codestable：007 的宽度只适用于气泡模式，003–006 的右键行为两种布局共用。无现有规格需同步。

站点反馈：启动阶段读取 `site.desktopView` 抛错，按钮和右键菜单未注册。改为初始化时注册按钮，在组件渲染时判断桌面视图；仅在 HTML 同时带有 `desktop-view` 和 `cb-native` 时停用气泡样式。

带启动期访问限制的浏览器样例复现了旧版报错。修复后，Firefox、Chromium、WebKit 均通过注册、桌面与手机视图切换、刷新恢复及右键操作检查。尚待实际频道确认。
