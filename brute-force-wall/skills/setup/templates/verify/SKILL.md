---
name: verify
description: Use before committing a change, and whenever asked to verify one, to start this repo's app or service from a fresh clone, exercise the changed part, try one input that should fail, and keep the output as evidence.
---

# Verify

Tests passing doesn't show the change works. Running it does. Do these in order and keep what each
prints. If a step is slow or flaky, say so in your report rather than skipping it.

## Install

{{INSTALL}}

## Start

{{START}}

It is ready when: {{READY}}

## Test data

{{DATA}}

## Exercise the change

Drive the part the change touches through the surface a user sees ({{SURFACE}}). Then try one
input that should be refused, and check that it is.

## Evidence

Put in your report the commands you ran and what they printed: output, response bodies, or a
screenshot. Then stop what you started.
