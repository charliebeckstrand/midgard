/**
 * The row count above which a list renders only the rows in view, plus
 * overscan. A window costs the same at each row count, and a full render of
 * Grid, List, or JsonTree costs more than the window from about 100 rows
 * (`__benchmarks__/browser/findings/grids.md`). @internal
 */
export const WINDOW_ABOVE = 100

/** The rows that a window renders above and below the rows in view, so a fast scroll finds them in place. @internal */
export const OVERSCAN = 10
