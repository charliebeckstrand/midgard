# Map roadmap

> **Goal: small, clear work on the map, one pull request each.**
> Each item names its proof.

## Next

1. **A controlled view.**
   `onViewChange` reports the transform, and its TSDoc names "persist a view" as a use, but no prop gives a view back.
   Add `view` and `defaultView` beside it (CONVENTIONS.md §4.9), with the clamp of the zoom.
   Prove that a stored view comes back in a render test.

2. **A bench for the merge tree.**
   The cluster pass builds a merge tree, and `map-compute.bench.ts` has no case for it.
   Add a case on a dense pile of points, so a later change to the cluster pass has a number to compare.
