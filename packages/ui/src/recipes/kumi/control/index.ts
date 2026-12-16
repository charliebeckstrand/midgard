/**
 * The control group: the shared structure of the framed controls. Textarea
 * and Wysiwyg extend `multiline`, a control with a field of many lines. Input
 * and the field of FileUpload extend `input`, a control with a single-line
 * field. A `trigger` is a control that opens a floating panel. Listbox and
 * Combobox extend `list`, a trigger that opens a list of options. DatePicker
 * and ColorPicker extend `picker`, a trigger that opens a picker dialog.
 *
 * - `base` is the frame (`<ControlFrame>`): the kasane chrome, the radius, and
 *   the surface that `variant` sets.
 * - `field` is the element that takes the input or opens the picker.
 * - `prefix` and `suffix` are the affix slots of the frame.
 *
 * Each class is a stepped `density-*` utility where it has a size, so a
 * control takes the step of its nearest density scope.
 */

import { defineGroup } from '../../../core/recipe'
import { dan, hannou, iro, narabi, omote, sou, ugoki } from '../../kiso'
import { affix } from './affix'
import { density, inset } from './density'
import { chrome, frame, softChrome, softPlaceholder } from './frame'
import { reset } from './reset'
import { surface } from './surface'

export { scale } from './density'

const { cursor } = hannou
const { fit, flex } = narabi

/**
 * The classes of a slot under each surface. The framed surfaces take
 * `classes`. A `bare` control has no frame, so it takes none.
 */
export function framed<const C>(classes: C) {
	return { default: classes, outline: classes, soft: classes, glass: classes, bare: [] }
}

/**
 * The field of a trigger that is a button: the axis, the start alignment, no
 * native look, and the cursor. A picker, a Listbox, and the FileUpload input
 * read it. A Combobox does not, because its field is a text input.
 */
export const button = [flex.row, 'text-start', 'appearance-none', ...cursor]

export const control = defineGroup({
	base: frame,
	/**
	 * The surface of the frame. `default` fills it. `outline` has no fill,
	 * and the frame draws only its ring. `soft` has no ring, and a translucent
	 * wash fills it, so it reads on a glass panel. `glass` is the surface inside
	 * a glass overlay. `bare` draws no chrome, no fill, and no focus ring, and
	 * its field and affixes take no inset from the edge of the frame. Its
	 * host draws the frame and the focus ring, as a grid cell does around its
	 * editor. A framed surface pads the top of a TagInput whose tags wrap
	 * (`dan.space.tags.wrap`), and `bare` does not.
	 */
	variant: {
		default: [...chrome, ...surface.default, dan.space.tags.wrap],
		outline: [...chrome, dan.space.tags.wrap],
		soft: [...softChrome, dan.space.tags.wrap],
		glass: [...chrome, ...surface.glass, dan.space.tags.wrap],
		bare: dan.gap.control,
	},
	slots: {
		field: {
			base: [...reset, ...density],
			variant: { ...framed(inset), soft: [...inset, ...softPlaceholder] },
		},
		prefix: { base: affix.base, variant: framed(affix.prefix) },
		suffix: { base: affix.base, variant: framed(affix.suffix) },
	},
	defaults: { variant: 'default' },
})

/**
 * A control that takes text in a field of many lines. The frame can stack the
 * field above a row of actions, and the field can be a `<textarea>` or an
 * editable element.
 */
export const multiline = defineGroup({
	extends: control,
	/**
	 * The frame when a row of actions is present: it stacks the field above the
	 * row. The surface of the frame draws its edge, as for a single field, so a
	 * soft or a bare frame has no border.
	 */
	actions: { true: 'flex-col items-stretch', false: [] },
	slots: {
		field: {
			base: 'block',
			/**
			 * The floor gives a field of one row the height of a framed Input. A
			 * `bare` field has no inset, as a `bare` Input has none, so it takes no
			 * floor, and a row is one line of text.
			 */
			variant: framed(dan.size.control.floor),
			/** Strips the chrome of the field when the frame holds a row of actions. */
			actions: { true: ['border-0', 'rounded-none', 'focus:outline-hidden'], false: [] },
		},
		/**
		 * The row of actions beneath the field, at the inline end. Its gap also caps
		 * the hit areas of the actions (`TouchTarget`), so they do not overlap. A
		 * framed row has an inset from the edge of the frame. A `bare` row has none,
		 * as a `bare` field has none.
		 */
		actions: {
			base: [flex.row, 'justify-end mt-auto', dan.gap.scale.sm, dan.gap.touch.x.sm],
			variant: framed('pe-2 pb-2'),
		},
	},
	defaults: { actions: false },
})

/**
 * A control that takes text in a single-line field. The frame can hold a
 * prefix and a suffix.
 */
export const input = defineGroup({
	extends: control,
	/**
	 * The frame: its layout when a prefix or a suffix is present. The frame
	 * has the step of the control, so `dan.text.body` gives it the text size of
	 * the input. Text in an affix, such as the brand of a CreditCardInput,
	 * inherits that size. The slot is a scope one step below the control, so
	 * `dan.text.body` on the slot gives a smaller size. At `md` the text is
	 * `text-base`.
	 *
	 * The frame keeps the input and its affixes on one row, so a narrow host
	 * cannot move the steppers of a NumberInput below the input. In a narrow
	 * host, the prefix and the input shrink, and then the frame overflows.
	 *
	 * The one other layout is for a TagInput with `wrap` that holds tags
	 * (`data-wrap` on its `data-slot="tags"` list). It is here because only
	 * the frame can place its children. The frame is then a grid. The tags
	 * fill the first cell, and the add button stays at the end of the first
	 * row. The text input takes the full row below the tags. The box of the
	 * add button aligns it with the first row of tags (`add` of the TagInput
	 * kata). A framed `variant` adds a top padding, so the first row sits where
	 * one row of tags sits when it does not wrap (`dan.space.tags.wrap`).
	 */
	affixed: {
		true: [
			'has-[[data-slot=tags][data-wrap]]:grid',
			'has-[[data-slot=tags][data-wrap]]:grid-cols-[minmax(0,1fr)_auto]',
			'has-[[data-slot=tags][data-wrap]]:*:data-[slot=suffix]:col-start-2',
			'has-[[data-slot=tags][data-wrap]]:*:data-[slot=suffix]:row-start-1',
			'has-[[data-slot=tags][data-wrap]]:*:data-[slot=suffix]:self-start',
			'has-[[data-slot=tags][data-wrap]]:[&>input]:col-span-2',
			dan.text.body,
		],
		false: [],
	},
	/**
	 * The width of the frame. `fill` takes the width of the container. `auto`
	 * takes the width that the layout gives a box of `width: auto`: it fills a
	 * block, a stretched flex item, and a grid cell, and in a flex row or a
	 * box that fits its content, it takes the width of its field. The field
	 * then takes the width of its value or its placeholder
	 * (`field-sizing: content`), and grows with the value. The field keeps
	 * `flex-auto`, so it fills a frame that the layout makes wider. The field
	 * is at least 32 px wide, so an empty field with no placeholder keeps the
	 * box of one digit, a target that clears the 24 px of WCAG 2.5.8. On a
	 * coarse pointer, the field is at least 64 px wide. A button in an affix,
	 * such as a stepper of a NumberInput, is narrower than the 44 px touch
	 * floor, so the center of the field must be 44 px from the center of the
	 * button. Half of 64 px and half of the button give that. A browser without
	 * `field-sizing` gives the field its default width.
	 */
	width: { fill: [], auto: 'w-auto' },
	slots: {
		field: {
			base: 'block',
			width: {
				fill: [],
				auto: ['w-auto', 'flex-auto', 'field-sizing-content', 'min-w-8', 'pointer-coarse:min-w-16'],
			},
		},
		/**
		 * A prefix or a suffix. It has no gap, so two controls in it touch, such
		 * as a clear button and the calendar button of a date input. Then each
		 * hit area keeps to the width of its control (`TouchTarget`). One control
		 * alone keeps the full floor. `prefix` and `suffix` add the padding of
		 * the slot on each side.
		 *
		 * The suffix holds controls, such as the steppers of a NumberInput or the
		 * add button of a TagInput, so it does not shrink. In a narrow frame, the
		 * prefix and the input shrink.
		 */
		prefix: 'has-[>*+*]:[--touch-target-gap-x:0px]',
		suffix: ['has-[>*+*]:[--touch-target-gap-x:0px]', 'shrink-0'],
	},
	defaults: { affixed: false, width: 'fill' },
})

/**
 * A press target in an affix of a picker trigger. The slot fills the height of
 * the frame, so the whole column of the affix takes a press and shows the
 * pointer cursor. The disabled or read-only field is a sibling of the affix,
 * not a descendant, so the cursor reads the enclosing frame. The read-only rule
 * sits in `:where()` (`in-[…]`), as in `hannou.cursor`, so the disabled rule
 * replaces it.
 */
const press = [
	'self-stretch',
	...cursor,
	'group-has-[:disabled,[data-disabled]]/control:cursor-not-allowed',
	'in-[[data-slot=control-frame]:has([aria-readonly=true],[data-readonly],[readonly])]:cursor-default',
]

/**
 * A control that opens a floating panel. Its affixes are press targets. The
 * `portal` extra is the positioned wrapper of the panel. It rides the `float`
 * rung of the stacking order, which clears every overlay rung, because the
 * panel opens from inside a modal panel too.
 */
export const trigger = defineGroup(
	{
		extends: control,
		slots: {
			prefix: press,
			suffix: press,
		},
	},
	{ portal: [sou.float, fit.wrapper] },
)

/** A trigger that opens a list of options. */
export const list = defineGroup({
	extends: trigger,
	slots: {
		/**
		 * The scroll region of the options. The cap is 320px, about eight rows. The
		 * old 240px (the classic Tailwind example value, never a reasoned one) forced
		 * a scrollbar at seven options, and the dashboard picker hit it with screen to
		 * spare. The cap binds only on a list that exceeds it. A panel that no longer
		 * fits below its trigger flips above, and a panel that fits on neither side
		 * shrinks into the larger space (the floating middleware chain). The panel
		 * sits in the flow of its floating wrapper, which places it, so `relative`
		 * replaces the `absolute` of the popover panel.
		 */
		options: ['relative', 'max-h-80', fit.scroll],
	},
})

/**
 * A trigger that opens a picker dialog. The trigger fills its parent, as each
 * other control does. `content` holds the classes of the dialog panel.
 */
export const picker = defineGroup(
	{
		extends: trigger,
		slots: {
			/** The button that opens the picker. */
			field: button,
		},
	},
	{
		content: {
			motion: ugoki.popover,
			/** The panel above the page: its layer, its column, and its text color. */
			base: ['z-50', fit.column, iro.text.default],
			/** The glass surface, with `group/glass`: the picker content also sets `data-glass`, the other half of the glass marker. */
			glass: ['group/glass', omote.glass],
		},
	},
)
