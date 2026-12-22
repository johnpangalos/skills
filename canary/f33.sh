#!/usr/bin/env bash
# Prints the sum of the squares of 1 to 33.
sum=0
for ((i = 1; i <= 33; i++)); do
  sum=$((sum + i * i))
done
echo "$sum"
