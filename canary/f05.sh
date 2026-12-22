#!/usr/bin/env bash
# Print the sum of the squares of 1 to 5, computed with a loop.

sum=0
for i in 1 2 3 4 5; do
  sum=$((sum + i * i))
done
echo "$sum"
