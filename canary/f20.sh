#!/usr/bin/env bash
# Print the sum of the squares of 1 to 20.
sum=0
for ((i = 1; i <= 20; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
