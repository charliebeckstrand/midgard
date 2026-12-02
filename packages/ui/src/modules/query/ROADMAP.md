# Query roadmap

> **Goal: small, clear work on the query engine, one pull request each.**
> Each item names its proof.

## Next

1. **A date range operator.**
   The `date` set of `engine/query-operators.ts` holds `on`, `before`, and `after`.
   `between` is a numeric operator only.
   Add `between` to the `date` set, with a range editor of `DatePicker`.
   Prove the match and the summary in the engine tests.

2. **Compile the rule value once.**
   `compileNode` in [`engine/query-evaluate.ts`](engine/query-evaluate.ts) lowers the text of the rule value again for each row, and an `in` matcher walks its whole set for each row.
   Make each compiled test hold the lowered text or a `Set`.
   Add an `in` row with a large set to `query-evaluate.bench.ts` to show the delta.
