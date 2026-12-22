#!/usr/bin/env bash
sum=0
for ((i = 1; i <= 28; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
