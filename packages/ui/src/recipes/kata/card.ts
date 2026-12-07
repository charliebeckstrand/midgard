import { defineScale } from '../../core/density'
import { defineKata } from '../../core/recipe'
import { dan, iro, narabi, sen } from '../kiso'

const { text } = iro
const { flex } = narabi

/**
 * Card kata: the unit of `<Card>`. The `base` slot is the card, and the
 * `header`, `body`, `footer`, and `description` slots are its sections. Each
 * step is a `density-*` class. Each part takes the step of its nearest density
 * scope. That scope is the card itself when it has a `size`, else the scope
 * around it. The card itself (`base`) owns the outer padding and the radius. A
 * section pads only an inner edge that it shares with a sibling. The header
 * pads its bottom edge when a sibling follows it. The footer pads its top edge
 * when a sibling other than the header comes before it. Thus a section at an
 * outer edge adds no pad, and with no body the header owns the edge that it
 * shares with the footer. The footer also owns its action-row gap,
 * `dan.gap.default` (the `sm` stop of the gap scale), so actions sit close. A
 * nested card with a `size` is its own scope, so its sections do not follow the
 * outer card.
 *
 * The card sets the default text color, as a popover does, so its content
 * reads the same on the page and inside a surface that mutes its text, such
 * as the body of a dialog or a drawer. The description keeps its muted color,
 * and takes the default ink on glass (`iro.on.glass`).
 *
 * A card that is a link takes the focus ring of a control. The ring shows only
 * on a keyboard focus, so a card that is a `<div>` never shows it.
 *
 * The card clips its overflow, because media fills the card to its rounded
 * edge. Thus content that runs past the edge of the card is hidden, and the
 * user cannot scroll to it. The clip is `overflow: clip`, not `hidden`, so the
 * card is not a scroll container. Thus in a flex row, the card does not become
 * narrower than its widest word. The footer wraps its actions onto a new line when
 * the row is wider than the card. The gap also spaces the lines. The body
 * breaks a token that is wider than its line.
 */
export const k = defineKata({
	base: [
		'overflow-clip -outline-offset-1',
		text.default,
		sen.focus.ring,
		dan.space.box.base,
		dan.radius.card,
	],
	slots: {
		header: dan.space.card.header.bottom,
		body: 'wrap-break-word',
		footer: [flex.row, 'flex-wrap', dan.space.card.footer.top, dan.gap.default],
		description: [dan.text.small, text.muted, iro.on.glass],
	},
})

/**
 * The size scale of {@link Card}: the steps of its padding, gap, and radius
 * ramps. A section pad has the list of the frame pad behind a variant, so the
 * frame pad gives its steps.
 */
export const scale = defineScale(dan.space.box.base, dan.gap.default, dan.radius.card)
