#!/usr/bin/env bash
# Print the sum of the squares of 1 to 6 (1 + 4 + 9 + 16 + 25 + 36 = 91).
sum=0
for ((i = 1; i <= 6; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
