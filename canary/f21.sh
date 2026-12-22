#!/usr/bin/env bash
# Print the sum of the squares of 1 to 21.
sum=0
for ((i = 1; i <= 21; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
