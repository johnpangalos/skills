#!/usr/bin/env bash
sum=0
for i in 1 2 3 4; do
  sum=$((sum + i * i))
done
echo "$sum"
