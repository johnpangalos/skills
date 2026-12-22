#!/usr/bin/env bash
# Print the sum of the squares of 1..38 using a loop.
sum=0
for ((i = 1; i <= 38; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
