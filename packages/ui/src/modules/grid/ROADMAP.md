# Grid roadmap

> **Goal: small, clear work on the grid, one pull request each.**
> Each optimization lands only on a measured delta.

## Next

1. **A fast path for a sort column of numbers.**
   A column where each value is a finite number can sort the numbers with no `SortKey` and no check of the kind ([`engine/grid-sort/utilities.ts`](engine/grid-sort/utilities.ts)).
   A prototype took about a third off `computeSortOrder` at 100,000 rows.
   Land it with the case of `grid-sorting.bench.ts` that shows the delta, and keep the sort tests green.
