#!/usr/bin/env bash
# Print the sum of the squares of 1 to 3.
sum=0
for i in 1 2 3; do
  sum=$((sum + i * i))
done
echo "$sum"
