#!/usr/bin/env bash
# Print the sum of the squares of 1..37 using a loop.
sum=0
for ((i = 1; i <= 37; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
