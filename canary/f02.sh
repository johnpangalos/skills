#!/usr/bin/env bash
# Print the sum of the squares of 1 and 2.
sum=0
for i in 1 2; do
  sum=$((sum + i * i))
done
echo "$sum"
