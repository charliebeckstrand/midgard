/**
 * Hannou active: the keyboard-roved item (`data-active`). The `item` group
 * reads it (`kumi/item`), so each unit whose roving cursor marks the active row
 * with `data-active` gets it.
 *
 * A roved row does not take focus. The cursor mark of the list
 * (`useMarkCursor`) paints its wash and its outline, and travels to the next
 * roved row. Each row is `relative` and `isolate`, so the mark fills its row
 * and paints under its content. A row that is not roved is also positioned:
 * the list moves the mark after the row loses `data-active`, and the mark must
 * keep the box of that row to travel from it. Under forced colors the row maps to `Highlight`
 * and `HighlightText`, as `sen.forced.focus` does for a focused row, and the
 * mark hides. The forced pair wins with `!` over each hover step, because a
 * hovered row is often the roved row.
 *
 * Layer: kiso · Concern: active (roved) tint
 */

export const active = [
	'relative isolate',
	'forced-colors:data-active:bg-[Highlight]! forced-colors:data-active:text-[HighlightText]!',
]
