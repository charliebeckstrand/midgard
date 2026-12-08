import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { sen } from '../kiso'

const { border } = sen

export const k = defineKata({
	base: ['border-0'],
	orientation: {
		horizontal: 'w-full border-t',
		// `h-auto` resets Preflight's `hr { height: 0 }`; without it `self-stretch`
		// has a definite cross-size to stretch from and the rule collapses to 0px.
		vertical: 'h-auto self-stretch border-s',
	},
	soft: {
		true: [...border.color.subtle],
		false: [...border.color.default],
	},
	defaults: { orientation: 'horizontal', soft: false },
})

/** Recipe variant props for {@link Divider}: the styling axes its kata exposes (`orientation`, `soft`), for consumers composing custom slots. */
export type DividerVariants = Omit<VariantProps<typeof k>, 'orientation' | 'soft'> & {
	/** The axis of the rule. @defaultValue 'horizontal' */
	orientation?: VariantProps<typeof k>['orientation']
	/** Gives the rule the subtle border color. @defaultValue false */
	soft?: VariantProps<typeof k>['soft']
}
