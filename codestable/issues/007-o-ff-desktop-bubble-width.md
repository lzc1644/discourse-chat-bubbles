---
kind: issue
title: 收窄桌面聊天长气泡
type: ff
status: open
created: 2026-12-18
---

桌面短消息按内容收缩，长消息最多占消息行的 70%，上限 34rem。双方普通消息、引用回复与线程共用上限，移动端仍为 76%。

- 改动：`common/common.scss` 用同一个宽度变量控制普通气泡和回复、线程的网格列。
- 验证：Sass 编译和 git diff --check 通过。Chromium、Firefox、WebKit 同结构样例验证了桌面 1140、680、360px 和手机 390px 下的左右对齐、长链接换行以及引用与正文同宽。待站点实测。
- codestable：沿用 001 的回复布局，无既有规格需同步。
