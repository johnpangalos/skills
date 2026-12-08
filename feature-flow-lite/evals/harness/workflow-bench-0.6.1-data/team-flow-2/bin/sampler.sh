#!/bin/bash
while [ ! -f /tmp/ff-flow-2/STOP ]; do
  read l1 _ < /proc/loadavg; used=$(free -m | awk '/Mem:/{print $3}'); disk=$(df --output=avail -BG /tmp | tail -1 | tr -dc 0-9)
  nc=$(pgrep -fc 'claude -p' || true); nv=$(pgrep -fc vitest || true)
  echo "$(date -u +%H:%M:%S) load1=$l1 mem_used_mb=$used disk_free_gb=$disk claude_p=$nc vitest=$nv" >> /tmp/ff-flow-2/audit/resources.log
  sleep 15
done
