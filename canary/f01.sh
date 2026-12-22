#!/usr/bin/env bash
# Print the sum of the squares of 1..1 using a loop.
sum=0
for ((i = 1; i <= 1; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
