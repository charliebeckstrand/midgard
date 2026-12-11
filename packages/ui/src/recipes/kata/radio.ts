import type { ScaleStep } from '../../core/density'
import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, kasane, kokkaku } from '../kiso'
import { check } from '../kumi/check'

const { rounded, travel } = kasane
const { radio } = kokkaku

export const k = defineKata(
	{
		extends: check,
		base: [
			rounded.full,
			'not-has-[:disabled,[aria-disabled=true],[data-readonly]]:has-checked:hover:opacity-90',
			// A checked radio with no disc paints the look of the disc on its circle.
			// The disc follows the state that React reads, and a script can check a
			// radio with no event (`checked = true`, or the `value` of a
			// `RadioNodeList`). The circle follows the DOM, so it shows the radio that
			// the browser keeps until the next event moves the disc there.
			...mode(
				'has-checked:not-has-data-[slot=radio-disc]:border-(--check-border) has-checked:not-has-data-[slot=radio-disc]:bg-(--check-mark)',
				'dark:has-checked:not-has-data-[slot=radio-disc]:bg-(--check-mark)',
			),
			'has-checked:not-has-data-[slot=radio-disc]:shadow-[inset_0_0_0_--spacing(1.5)_var(--check-bg)]',
		],
		color: {
			zinc: mode(
				'[--check-bg:var(--color-zinc-900)] [--check-border:var(--color-zinc-950)]/90 [--check-mark:var(--color-white)]',
				'dark:[--check-bg:var(--color-zinc-500)] dark:[--check-border:var(--color-zinc-500)]/90',
			),
		},
		slots: {
			/**
			 * The disc of a checked radio: the `Mark` of the checked radio of the
			 * group. It covers the circle and its border, so it travels from circle
			 * to circle with its fill, its border, and its dot. The dot is the fill
			 * of the disc inside an inset ring of the checked color. The ring is
			 * 1.5 stops wide at each step, so the dot is the box less 14 px: 2 px
			 * to 10 px from `xs` to `xl`. The inset shadow is a color of the disc,
			 * so the dot fades with the disc in a dissolve. Forced colors show the
			 * native radio, so the disc does not paint there.
			 */
			disc: [
				'-inset-px border border-(--check-border)',
				// The dark half replaces the dark fill of the default mark too.
				...mode('bg-(--check-mark)', 'dark:bg-(--check-mark)'),
				rounded.full,
				'shadow-[inset_0_0_0_--spacing(1.5)_var(--check-bg)]',
				// The disc is the whole state of the radio, so it paints over each
				// radio that it crosses.
				travel.over,
				// A disc whose radio a script cleared hides, so only the radio that
				// the browser keeps looks checked. The copy that fades out in a
				// dissolve has a different slot, so it still paints.
				'[input:not(:checked)~&[data-slot=radio-disc]]:invisible',
				'forced-colors:hidden',
			],
			/**
			 * The row of a RadioField. The row of a toggle field is a stacking
			 * context, so it holds the z-index of the disc. While the disc travels
			 * out of the row, the row goes over the other rows of the group.
			 */
			field: travel.lift,
		},
	},
	{ skeleton: radio },
)

/** The size scale of {@link Radio}: the steps of its circle. */
export const scale = defineScale(dan.size.check.box)

/** Recipe variant props for {@link Radio}: the `color` axis of its kata, and the `size` step that the component writes as a density scope. */
export type RadioVariants = Omit<VariantProps<typeof k>, 'color'> & {
	/** The color of the circle when it is checked. @defaultValue 'zinc' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}
