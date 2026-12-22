#!/usr/bin/env bash
# Print the sum of the squares of 1 through 11.
sum=0
for ((i = 1; i <= 11; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
