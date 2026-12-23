# 0.8.3 test: what counts as better, fixed before any build

Written on 2026-12-23, before a single 0.8.3 build and before the tasks exist. It is here because
0.8.1 was tuned on two websites and its lead over plain xhigh there (0.3 to 0.95) had gone in the
first round on a visual task it hadn't seen.

## Versions

- `v081`: the current candidate.
- `v083`: 0.8.1, with the finished work tested by a fresh agent instead of by its builder. For visual
  work the same agent also gives the design critique.
- `v083-lean`: the same idea in half the words, without the advice that came from single tasks.
- `baseline-xhigh`: no skill, the most effort.

## Tasks

Four, made for this test: three changes to open source projects merged upstream after the model's
training data ends, and one visual task. Each is made by an agent that has not read any version of
the skill, the earlier results or the reason for the test. A task is dropped only if its reference
fails its own checks, never because of how a version did on it. The older tasks don't count here:
every version since 0.8 was written with some of them in view.

Five builds of each version on each task, judged blind by two judges per round of four.

## Measures

1. **Faults:** serious faults per build that a blind judge confirmed: ones they would want fixed
   before merging, listed apart from small ones (`serious_defects`). Every fault an auditor reports is
   tried on all four builds of the round, since one auditor's luck decided "would merge" before.
2. **Score:** the blind score, compared only within a round.
3. **Cost** per build, as the mean of the task means.

## Decision

`v083` or `v083-lean` replaces 0.8.1 only if all of these hold over the 20 rounds:

- at least 25% fewer confirmed faults than 0.8.1, with p < 0.05 in a paired permutation test;
- a mean score no more than 0.10 below 0.8.1's, and no more than 0.15 below xhigh's;
- a mean cost at most 20% above 0.8.1's, and below xhigh's.

If both pass, the lean one wins unless the longer one has at least 10% fewer faults. If neither does,
0.8.1 stays. The lean one also replaces 0.8.1 if it has no more faults and costs no more, with the
score rule above: fewer rules for the same result is better.

Amended the same day, still before any 0.8.3 build: the judges now list serious and small faults
apart. In the round before this one they were in one list, and most of what it counted was small.

No version is edited after its first build here. A new idea needs new tasks. Results are reported
per task as well, so one task can't carry the average unseen.
