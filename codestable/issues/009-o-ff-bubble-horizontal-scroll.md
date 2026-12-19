---
kind: issue
title: 修复气泡消息列表横滑露出空白
type: ff
status: open
created: 2026-12-18
---

气泡模式下，超宽内容只在消息正文内横向滚动，不再带动整个聊天列表。原生模式不变。

- 改动：`common/common.scss` 限制消息列表的横向滚动，允许正文内部滚动。
- 验证：Sass 编译、git diff --check 通过。Chromium 超宽表格样例中，1140px 桌面滚轮和 390px 手机模拟触摸分别使列表横移 190px、235px，修复后均为 0。表格内部横滑、列表竖滑正常，原生模式仍使用上游滚动规则。待实站确认。
- codestable：沿用 008 的模式边界，无规格需更新。
