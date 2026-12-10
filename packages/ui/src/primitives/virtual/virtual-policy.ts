/**
 * The row count above which a list renders only the rows in view, plus
 * overscan. A window costs the same at each row count. A full render of Grid
 * or List costs more than the window from about 100 rows, and of JsonTree from
 * about 200 (`__benchmarks__/browser/findings/grids.md`). @internal
 */
export const WINDOW_ABOVE = 100

/** The rows that a window renders above and below the rows in view, so a fast scroll finds them in place. @internal */
export const OVERSCAN = 10

/**
 * The row height in pixels that a window assumes until it reads the height of
 * a row. It sets only the count of rows in the first window. It is at most the
 * height of each row of the library, so the first window fills the screen.
 * @internal
 */
export const FIRST_ROW_ESTIMATE = 40
