/**
 * Text kata: the unit of `<Text>`, with two independent color
 * axes plus a type scale. `tone` pulls the semantic `iro.text` tokens
 * (default / primary / success / warning / error / muted) and is the
 * meaning-bearing axis. It is an emphasis ladder, not the feedback set
 * `severity` names on Alert and the Control cascade. `color` names a hue in
 * place of a purpose, and reads the bare entry of that hue in the palette: the
 * shade that clears AA on the page surface, which `tone` also reads. A consumer
 * sets one or the other: tone for emphasis, color for a hue.
 *
 * `pulse` marks text that reports work in progress, such as an upload. It is
 * `hannou.busy`: the pulse, with a standing dim in its place for a reader who
 * asked for less motion.
 *
 * `size` is a density step from `xs` to `xl` (`text-xs` to `text-xl`). The
 * component writes it as a density scope, and `sized` gives the text the step
 * of that scope. Without `size`, Text takes the size of its parent text, which
 * follows the density of its scope. `xs` is for a subordinate line set under a
 * `sm` one, such as the trailing readout of a legend entry under its label.
 */
import type { ScaleStep } from '../../core/density'
import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, kokkaku } from '../kiso'

const { palette, text } = iro

export const k = defineKata(
	{
		// Muted prose takes the default ink on glass (`iro.on.glass`).
		tone: { ...text, muted: [...text.muted, ...iro.on.glass] },
		color: {
			current: mode('text-current', 'dark:text-current'),
			...palette.bare,
		},
		pulse: { true: hannou.busy, false: '' },
		defaults: { tone: 'default', pulse: false },
	},
	{
		// One line: the line of the text of the parent, or the line of the explicit `size`.
		skeleton: { base: kokkaku.text.line, density: true as const },
		/** The text ramp of a Text with a `size`. */
		sized: dan.text.chip,
	},
)

/** The size scale of {@link Text}: the steps of its text. */
export const scale = defineScale(dan.text.chip)

/** Recipe variant props for {@link Text}: the `tone`, `color`, and `pulse` axes of its kata, and the `size` step that the component writes as a density scope. */
export type TextVariants = Omit<VariantProps<typeof k>, 'tone' | 'color' | 'pulse'> & {
	/** The emphasis of the text, which sets a semantic text color. @defaultValue 'default' */
	tone?: VariantProps<typeof k>['tone']
	/**
	 * A hue for the text, at the shade that clears text AA on the page surface.
	 * Set it in place of `tone` for a hue that names no purpose.
	 * @defaultValue No color: the `tone` sets the text color.
	 */
	color?: VariantProps<typeof k>['color']
	/**
	 * Pulses the text while the work that it reports is in progress, such as an
	 * upload. For a reader who asked for less motion, the text stays dim in place
	 * of the pulse.
	 * @defaultValue false
	 */
	pulse?: boolean
	/**
	 * The density step. Omit it to take the size of the parent. A step makes the
	 * text a density scope, so its children take the step too.
	 */
	size?: ScaleStep<typeof scale>
}
