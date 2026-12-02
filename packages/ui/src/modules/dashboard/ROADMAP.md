# Dashboard roadmap

> **Goal: small, clear work on the dashboard, one pull request each.**
> Each item names its proof.

## Next

1. **The board in the a11y corpus.**
   The corpus in `__tests__/a11y/cases` holds no `Dashboard` subject, so the axe baseline and the sweeps do not read the board.
   Add a subject with two tiles in view mode and one in edit mode.

2. **A bench for the board.**
   No benchmark under `src/__benchmarks__` measures the dashboard.
   Add a bench of the first mount of a board with many tiles, so a later change has a number to compare.
