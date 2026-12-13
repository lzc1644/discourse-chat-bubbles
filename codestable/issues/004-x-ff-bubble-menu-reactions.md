---
kind: issue
title: 右键气泡菜单加入快捷表情和表情选择器
type: ff
status: closed
created: 2026-12-13
---

# 右键气泡菜单加入快捷表情和表情选择器

桌面右键菜单顶部显示当前消息可用的快捷表情和完整选择器入口。窄栏没有快捷表情时显示带文字的入口；不可回应时不显示表情栏。

- 改动：`javascripts/discourse/api-initializers/chat-bubbles.js` 复用消息工具栏的表情操作，打开选择器时保留定位按钮；`common/common.scss` 设置按钮排布与已回应高亮。
- 验证：主题 JS、Sass 编译和 ESLint 通过。在本地 Discourse Chat 测试频道中，Chromium、Firefox、WebKit 均验证了连续右键、添加与撤销快捷表情、搜索并选择其他表情，核对了请求中的消息 ID 和表情。Chromium 另检查窄栏、禁用表情和深浅配色。
- codestable：补充 003 的右键菜单行为，无既有规格需更新。
