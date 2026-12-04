import { defineKata, mode } from '../../core/recipe'
import { kasane, sen, ugoki } from '../kiso'

const { rounded } = kasane
const { forced } = sen
const { spring } = ugoki

export const k = defineKata(
	{
		// The default shape is a rounded box. A host gives its own shape with a class.
		// Forced colors remove the fill, so an outline then marks the current item.
		base: [rounded.lg, ...mode('bg-zinc-200', 'dark:bg-zinc-700'), forced.outline],
	},
	{
		/**
		 * The springs of the travel. The edge that faces the new item moves on
		 * `lead`, and the edge behind it moves on `trail`. The size and the
		 * corners blend on `trail`.
		 */
		travel: { lead: spring.snap, trail: spring.slide },
	},
)
