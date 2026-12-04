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
		slots: {
			/**
			 * The focus ring that travels from the element that had the keyboard
			 * focus to the element that has it. It has the width and the color of
			 * each `sen.focus` ring. It sits on the page, over each surface, and
			 * takes no pointer.
			 */
			focus: [
				'pointer-events-none fixed z-50 box-border border-2 border-solid',
				...mode('border-blue-600', 'dark:border-blue-500'),
			],
		},
	},
	{
		/**
		 * The springs of the travel. The edge that faces the new item moves on
		 * `lead`, and the edge behind it moves on `trail`. The size and the
		 * corners blend on `trail`.
		 */
		travel: { lead: spring.snap, trail: spring.slide },
		/**
		 * The pace of a far travel. When the centers of the two boxes are more
		 * than `near` px apart, the springs slow by the square root of the
		 * distance over `near`, to at most `slowest` times their time, so a far
		 * travel glides and does not jump. Along the travel, the mark is at most
		 * `stretch` times the longer of its two boxes at rest, so a far travel
		 * does not draw a bar across each item between the two.
		 */
		pace: { near: 160, slowest: 2, stretch: 1.25 },
	},
)
