import { defineKata, mode } from '../../core/recipe'
import { dan, sen, ugoki } from '../kiso'

const { forced } = sen
const { spring } = ugoki

export const k = defineKata(
	{
		// Forced colors remove the fill, so an outline then marks the current item.
		base: [...mode('bg-zinc-200', 'dark:bg-zinc-700'), forced.outline],
	},
	{
		spring: spring.slide,
		/** The radius of a marker on a control or a button (`useActiveIndicatorRadius`). */
		control: dan.radius.control,
	},
)
