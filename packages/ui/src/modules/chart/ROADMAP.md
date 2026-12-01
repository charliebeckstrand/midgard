# Chart roadmap

> **Goal: small, clear work on the charts, one pull request each.**
> Each optimization lands only on a measured delta.

## Next

1. **Benches for the seat and pie cores.**
   `chart-geometry.bench.ts` has no case for `seatLayout` or `pieSlices`.
   Add a case for each at the rungs of the bench, so a later change to either core has a number to compare.

2. **Step interpolation.**
   `LineInterpolation` in `engine/chart-geometry/line.ts` is `'linear' | 'smooth'`.
   Add `'step'`, which holds each value until the next sample, as Recharts and ECharts do.
   Prove the path in a geometry test, and add a docs example.
