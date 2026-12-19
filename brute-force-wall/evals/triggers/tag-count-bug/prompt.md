---
tags: [trigger, ffl-should-trigger]
runs: 3
model: opus
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

bug: after I delete a recipe the counts on /tags still include it until I restart the server, and the tag filter shows a deleted recipe sometimes. find it and fix it, with a test that would have caught it
