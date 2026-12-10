/**
 * Code kata: serves both inline `<Code>` (the stepped `mark` surface) and the
 * block `<CodeBlock>`. The root slot is the inline mark. The other slots are
 * the chrome of the block: its `block` frame, the `canvas` of the theme, the
 * `content` and the `fallback` inside it, the `line` box of the copy button,
 * and the `copy` button, in the colors of a dark or a light canvas. The chrome takes the step of the
 * nearest density scope. At `md` the scroll box is `p-4`, and the code is
 * `text-sm`.
 */
import type { ScaleStep } from '../../core/density'
import { defineScale } from '../../core/density'
import { defineKata } from '../../core/recipe'
import { dan, kasane, narabi, omote, shaku } from '../kiso'

const { rounded } = kasane
const { mark } = shaku
const { rail } = omote
const { flex } = narabi

/**
 * The code-block canvas. It is the background of the Shiki theme of the block,
 * which the block writes to `--code-canvas`. With no value there, it is
 * `#0d1117`, the background of the default theme `github-dark-default`. It
 * does not change with the color mode.
 */
const canvas = 'bg-(--code-canvas,#0d1117)'

/**
 * The text of the block code: the text ramp of the inline mark, `text-sm` at
 * `md`. The line box of the copy button takes it too, so that box is one code
 * line tall at each step.
 */
const text = dan.text.small

export const k = defineKata({
	// The mark takes the step of its nearest density scope, as the text around
	// it does. An explicit `size` makes the mark its own scope.
	//
	// The box of inline text is the ascent and the descent of the font. Text
	// with no descender, such as `v2`, thus has more space below it than above
	// it. Where the browser trims an inline box (`inline-trim`), the mark trims
	// its text box to the cap height and the baseline, and a larger padding
	// (`mark.trim`) gives the same space on the two sides. The padding also
	// keeps the height of the mark when the mono font swaps in.
	base: [
		...mark.base,
		...mark.density,
		'inline-trim:[text-box:trim-both_cap_alphabetic]',
		...dan.space.mark.trim,
	],
	slots: {
		/** The frame of {@link CodeBlock}. */
		block: {
			// The frame has no padding. The padding is in the scroll box, so a swipe
			// on the padding scrolls the code too. The frame is a stacking context, so
			// the `canvas` layer paints over the background of the frame and under the
			// code and the CopyButton.
			base: [
				'group/code-block relative isolate overflow-hidden flex items-start',
				rounded.lg,
				canvas,
			],
			slots: {
				// The highlight paints this layer over the whole frame, in the background
				// of its theme. The frame under it paints the default canvas, so the server
				// output and the hydration render are the same without the highlight.
				/** The canvas of the theme of the highlight, under the code and the CopyButton. */
				canvas: ['absolute inset-0 -z-1', canvas],
				// The padding of an alert, `p-4` at `md`, on the four sides. The padding on
				// the side of the copy button is also the gap to it. While a line
				// overflows, the edge with more code behind it fades, and the content is a
				// tab stop with an inset ring.
				/** The scroll box of the code in the block. */
				content: ['flex-1', dan.space.alert, ...rail, text],
				/** The plain code of the block before the highlighter is ready. */
				fallback: 'text-zinc-400',
				copy: {
					slots: {
						// The copy button sits in the flex row, not in an absolute position. Its
						// line box is one code line tall, and `items-start` puts the box on the
						// first code line. The button centers on the box and overhangs it into
						// the padding of the block. At `md` the sm button (26px) overhangs the
						// 22px `text-sm` line by 2px on each side. Thus the row stays one line
						// tall, the glyph centers on the first code line, and a block of one line
						// is vertically centered.
						/** The line box of the copy button, one code line tall. */
						line: [flex.row, 'h-lh box-content', dan.space.code.copy, text],
						// The button takes the colors of a dark or a light canvas from the type of
						// the theme. The `canvas` layer writes the type to `data-canvas`, and the
						// button reads it with `:has()` on the frame. The button is outside the
						// Suspense boundary of the highlight, so it hydrates before the highlight
						// and cannot take the type as a prop. The canvas does not change with the
						// color mode, but the bare button takes the colors of the color mode.
						/** The copy button, in the palette of the dark or the light canvas of the code. */
						button: [
							// On a dark canvas, such as that of the default theme, the bare
							// button's light-mode foreground (zinc-500 rest, zinc-950 hover) is too
							// dark to read; force its dark-mode values in light mode too. Gate on
							// `not-data-copied` and `not-data-failed` so the override paints only
							// the rest (clipboard) state and yields to the `color="green"` palette
							// of the copied state and the `color="red"` palette of the failed state:
							// CopyButton writes each attribute only while its state holds.
							// Unscoped, the unprefixed `text-zinc-400` clobbers green's light rest
							// shade (dark is spared only because its green is `dark:`-prefixed, a
							// separate tailwind-merge group).
							//
							// The hover rule repeats the `not-disabled:not-data-disabled` gates of the
							// bare hover. It is then more specific than the bare hover, so it wins over
							// it. With the copied gate only, the two rules have the same specificity,
							// and Tailwind writes the bare hover after it.
							'not-data-copied:not-data-failed:text-zinc-400',
							'not-data-copied:not-data-failed:not-disabled:not-data-disabled:hover:text-white',
							// On a light canvas, the colors of a dark canvas and the dark-mode colors
							// are too light to read. They are zinc-400 and white at rest, green-500
							// and green-400 in the copied state, and red-500 and red-400 in the
							// failed state. Thus the light-mode colors paint in each color mode and
							// each state. The `data-copied` and `data-failed` gates keep the three
							// states apart. The `:has()` adds an
							// attribute to each selector, so each rule is more specific than the rule
							// of a dark canvas and the bare rule of its state, and it wins over them.
							'group-has-[[data-canvas=light]]/code-block:not-data-copied:not-data-failed:text-zinc-500',
							'group-has-[[data-canvas=light]]/code-block:not-data-copied:not-data-failed:not-disabled:not-data-disabled:hover:text-zinc-950',
							'group-has-[[data-canvas=light]]/code-block:dark:data-copied:text-green-700',
							'group-has-[[data-canvas=light]]/code-block:dark:data-copied:not-disabled:not-data-disabled:hover:text-green-800',
							'group-has-[[data-canvas=light]]/code-block:dark:data-failed:text-red-700',
							'group-has-[[data-canvas=light]]/code-block:dark:data-failed:not-disabled:not-data-disabled:hover:text-red-800',
						],
					},
				},
			},
		},
	},
})

/**
 * The size scales of the kata. `mark` holds the steps of the inline mark text
 * and padding. `block` holds the steps of the block text and padding.
 */
export const scale = {
	mark: defineScale(...mark.density),
	block: defineScale(text, dan.space.alert),
} as const

/** Recipe variant props for inline {@link Code}: the `size` step that the component writes as a density scope. */
export type CodeVariants = {
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale.mark>
}

/**
 * Recipe variant props for {@link CodeBlock}: the `size` step that the block
 * writes as a density scope, from the steps of its own ramps. The block chrome
 * has no other variants.
 */
export type CodeBlockVariants = {
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale.block>
}
