/**
 * Hannou active: the keyboard-roved item (`data-active`). The `item` group
 * reads it (`kumi/item`), so each unit whose roving cursor marks the active row
 * with `data-active` gets it.
 *
 * A roved row does not take focus. The cursor mark of the list
 * (`useMarkCursor`) paints its wash and its outline, and travels to the next
 * roved row. Each row is `relative` and `isolate`, so the mark fills its row
 * and paints under its content. The list moves the mark after the old row
 * loses `data-active`. Thus each row keeps its position, and the mark travels
 * from the box of the old row.
 *
 * While the mark travels, its row goes under the other rows
 * (`has-data-traveling:-z-1`), so the labels of the rows that it crosses paint
 * over it. Each list that holds a cursor mark is `isolate`, so that row stays
 * above the panel. Under forced colors the row maps to `Highlight`
 * and `HighlightText`, as `sen.forced.focus` does for a focused row, and the
 * mark hides. The forced pair wins with `!` over each hover step, because a
 * hovered row is often the roved row.
 *
 * Layer: kiso · Concern: active (roved) row
 */

export const active = [
	'relative isolate has-data-traveling:-z-1',
	'forced-colors:data-active:bg-[Highlight]! forced-colors:data-active:text-[HighlightText]!',
]
