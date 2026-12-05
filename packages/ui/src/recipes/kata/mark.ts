import { defineKata, mode } from '../../core/recipe'
import { kasane, sen, sou, ugoki } from '../kiso'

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
			 * focus to the element that has it (`sen.focus.travel`). It sits on the
			 * page, over each surface (`sou.focus`), and takes no pointer.
			 */
			focus: ['pointer-events-none fixed', sou.focus, sen.focus.travel],
			/**
			 * The cursor of a list that roves with `data-active` (`useMarkCursor`):
			 * the wash and the outline of the roved row, which travel to the next
			 * active row. It fills the row under its content. Forced colors give the
			 * row the `Highlight` pair (`hannou.active`), so the mark hides there.
			 */
			cursor: [
				'pointer-events-none absolute inset-0 -z-1 rounded-[inherit]',
				...mode(
					'bg-zinc-950/5 group-data-glass/glass:bg-zinc-950/10',
					'dark:bg-white/5 dark:group-data-glass/glass:bg-white/10',
				),
				sen.focus.cursor.mark,
				'forced-colors:hidden',
			],
		},
	},
	{
		/**
		 * The spring of the travel. The position, the size, the stretch, and the
		 * corners of the mark move on it together, so the mark arrives in one
		 * motion.
		 */
		travel: spring.slide,
		/**
		 * The spring of a travel with the `'reduced'` mark motion, with no
		 * stretch. Its damping is
		 * at least twice the square root of its stiffness, so it does not go
		 * past the new item.
		 */
		glide: { ...spring.slide, damping: 35 },
		/**
		 * The pace of a far travel. When the centers of the two boxes are more
		 * than `near` px apart, the spring slows by the square root of the
		 * distance over `near`, to at most `slowest` times its time, so a far
		 * travel glides and does not jump. Along the travel, the mark stretches
		 * to at most `stretch` times the longer of its two boxes at rest, at the
		 * middle of the travel, so a far travel does not draw a bar across each
		 * item between the two.
		 */
		pace: { near: 160, slowest: 2, stretch: 1.1 },
	},
)
