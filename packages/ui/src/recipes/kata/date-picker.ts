/**
 * Date-picker kata: the unit of the `<DatePicker>` trigger, which extends the
 * picker group, and the extras of its popover. The `field` slot is the button
 * that opens the calendar, and the `value` slot, with a `truncate` axis, is the
 * text in it. A stepped `content.body` gives the popover inset. `control`
 * (the input-mode field adjacency), `range` (its two fields), `icon`, `placeholder`, and the `content`
 * group are extras.
 * `relative` adds the layout of the relative popover: the preset `list`, the
 * `custom` range affordance, and the trigger chip row. The group gives the base
 * of `portal` and the base of `content`. The silhouette of the trigger is the
 * one of each framed control, `ControlSkeleton`.
 */
import { defineKata } from '../../core/recipe'
import { dan, iro, narabi } from '../kiso'
import { picker } from '../kumi/control'

export { scale } from '../kumi/control'

const { text } = iro
const { field, fit, flex } = narabi
const { content, portal } = picker.extras

// Portal-only inset around the Calendar plus the Calendar-to-footer gap;
// an inline Calendar carries no chrome of its own, so this lives here,
// not in the calendar kata. Each takes the step of the nearest density scope.
// The body scrolls when the floating layer caps the height of the panel.
const body = [flex.col, dan.space.box.base, dan.gap.y.sm, fit.scroll]

const extras = {
	// Input mode wraps the DateInput (its frame plus the error Message) in the
	// floating reference, so the Field's child-combinator adjacency can't reach
	// the nested message. Reuse that same adjacency here to space the message
	// from the input exactly as a <Field> would.
	control: field,
	// The two typed fields of a range, side by side at one width. In a narrow
	// form, each keeps the width of a full date and its buttons, and the end field
	// has one button more. Where the two do not fit, the end field wraps below.
	range: {
		group: ['flex flex-wrap items-start', dan.gap.default],
		start: [dan.size.dateRange.start, 'min-w-[min(100%,var(--date-range-start))] flex-1'],
		end: [dan.size.dateRange.end, 'min-w-[min(100%,var(--date-range-end))] flex-1'],
		message: 'w-full',
	},
	icon: [flex.row, 'pointer-events-none', text.muted],
	placeholder: text.muted,
	/** The positioned wrapper of the popover. The floating surface gives it the focus ring. */
	portal,
	content: {
		...content,
		body,
		dialog: {
			// The panel of the dialog on a phone. It holds focus for the
			// keyboard model, as the popover does, but it shows no ring, because a
			// tap does not mean keyboard focus.
			panel: 'outline-hidden',
			// The content of the dialog. The panel is the surface and gives the
			// inset, so the content keeps only the column and its gap.
			body: [flex.col, 'items-center', dan.gap.y.sm],
			// The actions of the picker in the footer row of the dialog. The auto
			// margin holds them at the start and the Close button at the end, also
			// when the picker shows no action.
			actions: 'me-auto',
		},
	},
	// Relative variant: the preset list and custom-range affordance in the
	// popover, plus the chip row inside the trigger. Color comes from the
	// Button/Badge recipes; these are layout-only.
	relative: {
		// A two-column grid filled column-major (`grid-flow-col`): the component
		// pins the row count so the leading presets stack down the first column and
		// the rest, trailed by the custom-range row, fill the second. `min-w` gives
		// the grid a stable floor independent of label length. Width-scoped here so
		// it never touches the single/range calendars.
		list: ['grid grid-flow-col', dan.gap.scale.sm, 'min-w-52'],
		// Preset rows read as a left-aligned menu rather than centered chips.
		preset: 'w-full justify-start',
		// The custom-range affordance in the second column, trailing the presets.
		custom: {
			// The row itself: label left, chevron right.
			row: 'w-full justify-between',
			// Custom mode: the back affordance above the stacked Start/End inputs.
			panel: [flex.col, dan.gap.scale.md],
			// The back affordance of custom mode, which returns to the preset list.
			back: ['justify-start', dan.gap.scale.xs],
		},
		// The trigger chip row wraps the chips (each `shrink-0`, see the view) onto
		// new lines rather than scrolling or shrinking them; the gap doubles as the
		// inter-row spacing. The button's `py` is one density step below its `px`
		// (tuned for a text line, not a taller chip), so the row adds `py-1` to
		// even the inset all around the chips. That is a constant one-step (4px)
		// gap at every size. No height pin: the trigger grows to fit the rows, like
		// TagInput's tag row.
		chips: [flex.row, 'flex-1 flex-wrap', dan.gap.scale.xs, 'min-w-0 py-1'],
	},
}

export const k = defineKata(
	{
		extends: picker,
		slots: {
			field: {
				base: [
					'justify-between',
					// The calendar icon is inside the button, not in a suffix slot. This gap
					// keeps it the control `px` from the value, as the Listbox chevron is.
					dan.gap.datePicker,
				],
			},
			/** The text of the selected value, which fills the row. */
			value: {
				base: ['block', 'flex-1'],
				truncate: {
					true: ['min-w-0', 'truncate'],
					false: '',
				},
			},
		},
		defaults: { truncate: true },
	},
	extras,
)
