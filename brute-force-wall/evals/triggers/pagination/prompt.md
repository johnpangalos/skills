---
tags: [trigger, ffl-should-trigger]
runs: 3
model: opus
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

add pagination to the recipes list: 10 per page, next and previous links, and keep the search and tag filter working across pages. add tests
