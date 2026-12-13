---
kind: issue
title: 气泡右键菜单优先向右下展开
type: ff
status: closed
created: 2026-12-13
---

桌面右键菜单与鼠标横纵各留 8px。右侧空间不足时换到左侧，底部空间不足时上移，避开输入框。

- 改动：`chat-bubbles.js` 按消息滚动区和菜单实际尺寸定位；`common/common.scss` 仅覆盖右键菜单的原生定位并限制高度。
- 验证：Sass 编译、ESLint 和 git diff --check 通过。Chromium、Firefox、WebKit 在同结构滚动样例中验证四角定位、连续右键和恢复普通菜单，未连接线上站点。
- codestable：更新 003 的定位行为，无既有规格需同步。
