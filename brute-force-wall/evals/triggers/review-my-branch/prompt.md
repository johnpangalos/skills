---
tags: [trigger, should-not-trigger]
runs: 3
model: opus
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

can you review the changes on my branch for security problems before I merge? mostly worried about the login redirect and the API
