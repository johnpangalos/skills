#!/bin/bash
# every 10 s: load average, memory used, and how many vitest/tsgo/chromium processes run
while [ ! -f /tmp/ff-team-1/STOP ]; do
  read l1 l5 _ < /proc/loadavg; used=$(free -m | awk '/Mem:/{print $3}')
  nv=$(pgrep -fc 'vitest' || true); nt=$(pgrep -fc 'tsgo' || true); nc=$(pgrep -fc 'chrom' || true)
  echo "$(date -u +%H:%M:%S) load1=$l1 mem_used_mb=$used vitest=$nv tsgo=$nt chromium=$nc" >> /tmp/ff-team-1/audit/resources.log
  sleep 10
done
