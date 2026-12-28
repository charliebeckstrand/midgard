/**
 * Panel kata: the unit of the panel slots that `createPanel` gives by default.
 * `stack` is the column of the slots, at the gap of the slot rhythm, which a
 * region inside a panel takes to keep that rhythm. `bar` is the header of a
 * closable panel, and `close` is the X close. `scroll` is the scroll region of a region inside a panel,
 * with the room of a panel body for the focus rings of its content. `slide`
 * holds the parts of a dialog whose tab panels slide from edge to edge.
 * `motion` is the motion of the panel of an overlay, and of the dim under it.
 */
import { defineKata } from '../../core/recipe'
import { dan, narabi, ugoki } from '../kiso'
import { panel, stack } from '../kumi/panel'

const { fit, flex } = narabi
const { bleed } = dan.space.panel

/**
 * The header of a closable panel: a row with the column of the title (`lead`)
 * and the X close at the end. The `md` gap less the padding that a `flush` icon
 * button at the end of `lead` puts into it keeps that button off the X. `lead` keeps the tight gap of the header between
 * the title and the description. It shrinks, so a long title wraps and does
 * not push the X past the edge.
 */
const bar = {
	base: ['flex-row items-center', dan.gap.scale.md],
	lead: [flex.col, 'min-w-0', 'flex-1', dan.gap.scale.sm],
}

/**
 * A dialog whose tab panels slide. A sliding `TabContents` clips its panels, and
 * a clip at the edge of the fields cuts their borders in the view. The body and
 * the container thus go to the edges of the dialog, and the padding of each
 * panel puts the fields back at the inset. The fields then go out of view at the
 * edge of the dialog. The block padding keeps the clip off the borders of the
 * first and the last field while the height travels.
 */
const slide = {
	body: [bleed.mx, bleed.p, bleed.py],
	contents: [bleed.mx, '-my-1'],
	panel: [dan.space.panel.x, 'py-1'],
}

export const k = defineKata(
	{ extends: panel },
	{
		stack,
		bar,
		close: dan.space.panel.close,
		scroll: [fit.scroll, dan.space.panel.room],
		slide,
		motion: ugoki.panel,
	},
)
