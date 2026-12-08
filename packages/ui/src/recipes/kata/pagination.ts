import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { dan, hannou, iro, kokkaku, narabi, sen } from '../kiso'

const { cursor, fg } = hannou
const { text } = iro
const { flex } = narabi
const { focus } = sen

// Each step of a page button and of a gap is in a stepped `density-*` class,
// as on Button. Thus the page list takes the step of its nearest density
// scope, as Previous and Next do. The line of the small text and the `sm`
// padding give the height of a button at each step, and the minimum width is
// that height (`core/density/geometry.ts`).
const pageText = dan.text.small
const pagePadding = dan.space.scale.p.sm
const pageWidth = dan.size.pagination.page

/**
 * The page list. `PaginationPages` renders the slots of a wide and a narrow
 * window, and marks each slot of one window only with `data-width`. The list
 * shows the wide window. Below the `sm` width of the pagination container, it
 * shows the narrow window, and below the `2xs` width, only the current page. A
 * list with no pagination container, as in the footer of Grid, keeps the wide
 * window. Previous and Next stay in the row at each width.
 */
const list = {
	base: [
		flex.row,
		'list-none',
		dan.gap.scale.xs,
		'm-0 p-0',
		'[&>li:has([data-width=narrow])]:hidden',
		'@max-sm/pagination:[&>li:has([data-width=narrow])]:list-item',
		'@max-sm/pagination:[&>li:has([data-width=wide])]:hidden',
		'@max-2xs/pagination:[&>li:not(:has([aria-current=page]))]:hidden',
	],
}

const button = {
	base: [
		// `z-1` lifts the button above its sibling `Mark`.
		'relative z-1',
		flex.inline,
		'justify-center',
		pageWidth,
		pagePadding,
		pageText,
		'font-medium',
		dan.radius.button,
		focus.ring,
		...cursor,
		// The page is the label under the wash of the `Mark`. It takes its ink on
		// the mark from `data-marked`, so its ink splits at the edge of a mark
		// that travels across it (`useMarkLabel`).
		...text.muted,
		fg.marked,
	],
	current: {
		true: '',
		false: [...fg.hover],
	},
}

const gap = {
	base: [flex.inline, 'justify-center', pageWidth, pageText, ...text.muted, 'select-none'],
}

export const k = defineKata(
	{
		// The gap also caps the hit areas of Previous and Next (`TouchTarget`). A
		// narrow grid hides the page list, and the two buttons then sit side by side.
		//
		// The root is the size container of the page list. A size container
		// takes no width from its content, so the root fills the inline axis. In a
		// flex row, the consumer gives it a width, for example `flex-1`.
		base: ['@container/pagination', 'w-full', flex.row, dan.gap.scale.xs, dan.gap.touch.x.xs],
		slots: {
			list,
			/** Positioning wrapper around each page button; hosts the `Mark` of the current page. */
			page: {
				base: 'group relative inline-flex',
				slots: {
					button,
					/** The `Mark` of the current page: the radius of the button at each step. */
					indicator: dan.radius.control,
				},
			},
			gap,
		},
		defaults: { current: false },
	},
	{ skeleton: kokkaku.pagination },
)

/** The size scale of {@link Pagination}: the steps of the text, the padding, the radius, and the width of a page button. */
export const scale = defineScale(pageText, pagePadding, dan.radius.button, pageWidth)

/** Recipe variant props for the {@link PaginationPage} button: its styling axes (`current`), for consumers composing custom slots. */
export type PageButtonVariants = {
	/** Marks the button as the current page. @defaultValue false */
	current?: VariantProps<typeof k>['current']
}
