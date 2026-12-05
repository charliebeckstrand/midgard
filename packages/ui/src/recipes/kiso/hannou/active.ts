/**
 * Hannou active: the keyboard-roved item (`data-active`). The `item` group
 * reads it (`kumi/item`), so each unit whose roving cursor marks the active row
 * with `data-active` gets it.
 *
 * A roved row does not take focus. The cursor mark of the list
 * (`useMarkCursor`) paints its wash and its outline, and travels to the next
 * roved row. Each row is `relative`, so the mark fills its row. The list moves
 * the mark after the old row loses `data-active`. Thus each row keeps its
 * position, and the mark travels from the box of the old row.
 *
 * The mark is `-z-1`, and each list that holds a cursor mark is `isolate`. The
 * mark thus paints under the content of each row in the list, also the rows
 * that it crosses, and over the panel. A row is not a stacking context, so it
 * does not change the order of paint or of the hit test. Under forced colors the row maps to `Highlight`
 * and `HighlightText`, as `sen.forced.focus` does for a focused row, and the
 * mark hides. The forced pair wins with `!` over each hover step, because a
 * hovered row is often the roved row.
 *
 * Layer: kiso · Concern: active (roved) row
 */

export const active = [
	'relative',
	'forced-colors:data-active:bg-[Highlight]! forced-colors:data-active:text-[HighlightText]!',
]
