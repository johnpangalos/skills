#!/usr/bin/env bash
sum=0
for ((i = 1; i <= 19; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
