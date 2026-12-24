#!/bin/sh
# Setup script for this repo's cloud environment: paste it into the environment's setup script
# field (it is cached, and should finish in under about five minutes). It installs what the
# checks need; it holds no secrets. Network access "Limited" with package managers allowed is
# enough for most repos.
set -e
# {{INSTALL}}: the repo's install command, e.g.
# pnpm install --frozen-lockfile
