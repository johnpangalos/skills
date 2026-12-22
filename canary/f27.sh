#!/usr/bin/env bash
# Print the sum of the squares of 1 to 27.
sum=0
for ((i = 1; i <= 27; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
