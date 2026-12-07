/**
 * Narabi nest: the geometry of a tree that indents each level under a mark column,
 * such as a chevron.
 *
 * A kata gives two inputs on the root of the tree. `--nest-mark` is the width
 * of the mark column, and `--nest-gap` is the gap after the mark. A stepped
 * input comes from a `density-set` ramp of `dan`, and a fixed input from an
 * arbitrary property. Each class here reads the two inputs. Thus one level of
 * indent is always the mark plus the gap, and the key of a child starts under
 * the key of its parent. No kata types an indent.
 *
 * Layer: kiso · Concern: nested indent
 */
export const nest = {
	/** The mark column: a chevron, or the spacer in place of a chevron on a row that does not open. */
	mark: 'w-(--nest-mark) flex-none',
	/**
	 * A column in place of the mark that holds other content. It is at least the
	 * width of the mark, and wider content makes it wider.
	 */
	lead: 'min-w-(--nest-mark) flex-none',
	/** The gap after the mark. */
	gap: 'gap-(--nest-gap)',
	/** The start padding of a nested group: one level. */
	indent: 'ps-[calc(var(--nest-mark)+var(--nest-gap))]',
	/**
	 * The start margin of a row whose mark column hangs before the box of the
	 * row: one level. The fill, the hover wash, and the ring of the row then
	 * start at the content after the mark.
	 */
	hang: 'ms-[calc(var(--nest-mark)+var(--nest-gap))]',
	/**
	 * The start margin of the column that hangs before its row (`hang`): minus
	 * one level. The column keeps its place, and the content after it also
	 * keeps its place.
	 */
	hung: '-ms-[calc(var(--nest-mark)+var(--nest-gap))]',
	/**
	 * A box of one level before a row that hangs its column (`hang`), at the
	 * full height of the row. It is the `::before` of the row, so a press in the
	 * space of the column lands in the row.
	 */
	reach:
		'before:absolute before:inset-y-0 before:end-full before:w-[calc(var(--nest-mark)+var(--nest-gap))]',
	/**
	 * The start padding of a flat row at the level `--nest-depth`, which the
	 * row sets in its style. A windowed tree has no nested groups, so each row
	 * pads to its level.
	 */
	depth: 'ps-[calc(var(--nest-depth,0)*(var(--nest-mark)+var(--nest-gap)))]',
} as const
