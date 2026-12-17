/**
 * Markdown kata: per-element prose surface for `<Markdown>`. The renderer walks
 * marked's tokens to a React tree, and pulls each element's classes from the
 * matching slot. Styling therefore rides on the target element, not the
 * wrapper. There is one slot per prose element: `base` (the
 * block wrapper), the `heading` level map, block text, lists, table parts, and
 * `img`. Code spans and fenced blocks render through the `Code` / `CodeBlock`
 * components instead of a slot here (see `markdown-renderer.tsx`).
 *
 * Deliberately text-color-agnostic: no slot sets a `text-*` color. The whole
 * tree therefore inherits the foreground of whatever container it renders in
 * (the page in the docs, a `ChatMessage` bubble in chat). Color is an inherited
 * CSS property, so simply omitting it is enough. It also spares every consumer
 * from having to override a baked-in palette to recolor the prose. White text
 * on the chat user bubble's blue fill is one. Rhythm, weight, size, list
 * markers, and the structural rule/border colors are the kata's concern;
 * foreground color is the container's.
 */
import { defineKata } from '../../core/recipe'
import { ji, omote, sen } from '../kiso'

const { size } = ji

// A code span renders at the fixed `sm` step of the inline Code recipe, which
// fits body text. In a heading, it takes a fraction of the heading size, so it
// grows with the heading and stays below the heading text.
const headingBase = ['font-semibold', '[&_code]:text-[0.875em]']

/** The alignment of a table cell that its column marks. */
// biome-ignore lint/plugin/no-physical-side: a table column that `:---` marks is left-aligned by name, and the map renders that name as the author wrote it
const align = { left: 'text-left', right: 'text-right', center: 'text-center' }

export const k = defineKata({
	// First/last-child margin collapse so the prose sits flush in its container
	// (API-reference rows, Example previews). No color: inherits the container.
	// A long word, such as a URL or a hash, breaks to stay in the container.
	// `anywhere`, not `break-word`, as in a chat bubble: the word then does not
	// set the min-content width, so the prose does not grow in a flex or grid
	// host.
	base: ['[&>:first-child]:mt-0', '[&>:last-child]:mb-0', 'wrap-anywhere'],
	slots: {
		heading: {
			base: headingBase,
			level: {
				1: [size.xl, 'mt-6 mb-3'],
				2: [size.lg, 'mt-6 mb-3'],
				3: [size.md, 'mt-5 mb-2'],
				4: [size.sm, 'mt-4 mb-2'],
				5: [size.sm, 'mt-4 mb-2'],
				6: [size.sm, 'mt-4 mb-2'],
			},
		},

		paragraph: 'my-3',
		strong: 'font-bold',
		em: 'italic',
		del: 'line-through',
		// Underlined and medium-weight, not colored: it stays distinguishable from
		// body text by underline alone (WCAG 1.4.1) and inherits the prose color.
		link: ['font-medium', 'underline underline-offset-2'],

		ul: 'my-3 list-disc ps-5',
		ol: 'my-3 list-decimal ps-5',
		// A list item tightens any nested list and drops its marker for a task item.
		li: {
			base: 'my-1 [&>:is(ul,ol)]:my-1',
			task: { true: 'list-none', false: '' },
		},
		checkbox: 'me-2',

		blockquote: ['my-4 border-s-2 ps-4 italic', ...sen.border.color.emphasis],
		hr: ['border-0 border-t', ...sen.border.color.default, 'my-6'],

		table: {
			base: 'w-full text-start',
			slots: {
				// A wide table scrolls in its own box (`omote.rail`), so the container of
				// the prose does not scroll. `break-word` keeps the min-content width of
				// each column at its longest word, so the columns do not shrink to one
				// character. The box is a grid of one `minmax(0,1fr)` column, so its own
				// min-content width is zero: the table does not widen the prose or a
				// chat bubble that fits its content, and scrolls in the box.
				scroll: ['my-4', ...omote.rail, 'grid grid-cols-[minmax(0,1fr)] wrap-break-word'],
			},
		},
		// Emphasis rule under the header, default rule under cells.
		th: { base: ['font-semibold', 'border-b px-3 py-2', ...sen.border.color.emphasis], align },
		td: { base: ['border-b px-3 py-2', ...sen.border.color.default], align },

		img: 'my-4 max-w-full rounded-lg',
	},
})
