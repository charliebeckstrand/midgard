/**
 * The row count above which a list renders only the rows in view, plus
 * overscan. A bench of Grid, List, and JsonTree (2026-12-10) found that a window
 * costs the same at each row count, and that a full render costs more than the
 * window from about 100 rows.
 */
export const WINDOW_ABOVE = 100

/** The rows that a window renders above and below the rows in view, so a fast scroll finds them in place. */
export const OVERSCAN = 10
