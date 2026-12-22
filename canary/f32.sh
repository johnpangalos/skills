#!/usr/bin/env bash
sum=0
for ((i = 1; i <= 32; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
