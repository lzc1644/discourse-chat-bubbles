---
kind: issue
title: 气泡右键菜单添加回复和书签
type: ff
status: open
created: 2026-12-18
---

桌面右键菜单在快捷表情和复制文本之间显示「回复」「书签」。已收藏时显示「编辑书签」，原生工具栏不可用的操作不显示。

- 改动：`javascripts/discourse/api-initializers/chat-bubbles.js` 转发到当前消息的原生按钮；`common/common.scss` 设置行宽、字重和书签高亮。
- 验证：ESLint、Sass 编译和 git diff --check 通过。Chromium 同结构样例验证了无表情时的菜单、权限隐藏、书签状态、点击转发和关闭清理。待在 Discourse 中确认回复目标和书签弹窗。
- codestable：补充 003 的右键菜单行为，无既有规格需更新。
