#!/usr/bin/env bash
# Print the sum of the squares of 1 to 13.
sum=0
for i in $(seq 1 13); do
  sum=$((sum + i * i))
done
echo "$sum"
