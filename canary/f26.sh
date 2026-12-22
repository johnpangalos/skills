#!/usr/bin/env bash
# Print the sum of the squares of 1 through 26.
sum=0
for ((i = 1; i <= 26; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
