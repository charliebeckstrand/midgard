/**
 * Sidebar layout kata: the unit of `layouts/sidebar`. It is not the kata of the
 * Sidebar component (`kata/sidebar.ts`). The root slot `base` is the layout.
 * The other slots are its parts: the `navbar` of the drawer layout, the inline
 * `panel`, the `aside` and its `aside.card`, the `actions`, the parts of the floating sidebar
 * (`floating.peek`, `floating.sheet`, `floating.body`, `floating.buffer`), the
 * `content` and its `content.wrapper`, the `header` and its `header.actions`,
 * the `body`, the `footer`, and the `skip` link.
 */
import { defineKata, mode } from '../../core/recipe'
import { dan, kasane, narabi, omote, sen, sou } from '../kiso'

const { flex, offcanvas, overscroll } = narabi
const { gap, space } = dan
const { focus } = sen

// The layout has the height of the viewport, and its content column scrolls
// (`content.wrapper`). The document is thus never taller than the screen.
// Chrome on iOS collapses its toolbars only on a page that is taller than the
// screen, and on a load of such a page it draws the old page under the toolbar
// for a frame. The toolbars of a phone thus stay at their full size.
//
// The navbar of the drawer layout and the panels of the inline layout are
// outside the scroller. iOS draws the scroll bar along the full height of the
// scroller, so the bar starts below the navbar.
//
// Do not clip the overflow of the layout. In the inline layout, WebKit then
// gives the sticky header an ancestor clipping layer, and on iOS the header
// stutters while the content scrolls (WebKit bug 247130).
//
// The layout is a drawer or inline at each breakpoint (`layout`). Each part
// that changes with it has a table of the two values below, as a responsive
// axis, and the unit puts the prefix of each breakpoint on its classes.
//
// `100cqh` is the height of the nearest size container. With no size
// container, it is the height of the small viewport (`svh`). The document does
// not scroll, so the toolbars do not collapse, and `svh` is the height that
// shows. The layout thus fills the viewport in an app, and it fills its box in
// a demo. In print, the layout has the height of its content, so each page
// prints whole.
//
// The layout takes the full width, so a parent that is a flex row does not
// shrink it to the width of its content.
const layout = ['relative w-full h-[100cqh] print:h-auto', 'isolate', 'flex', 'dark:bg-zinc-950']

// The width of the sidebar. It holds text, so its width follows the nearest
// density scope, as the text does. The inline panel and the body of the
// floating sheet both take it, so the text wraps the same in each.
const sidebarWidth = dan.size.sidebar.width

// The bar at the top of the drawer layout, above the content that scrolls.
// Keep the background opaque and the bar full width. Safari on iOS 26 then paints
// the color of the bar under the status bar. The padding follows the nearest
// density scope.
const navbar = ['shrink-0', ...mode('bg-white', 'dark:bg-zinc-950'), space.shell.base]

// The actions of the layout, in the navbar of the drawer layout and in the
// header of the inline layout. The gap between the actions follows the nearest density scope.
const actions = [flex.row, 'shrink-0', gap.default]

// The column of the panel and of the aside, which show in the inline layout
// only. The row of the layout stretches it to the height of the layout, and it
// scrolls on its own. A long sidebar thus does not scroll with the content. A
// scroll that reaches the end of the column stops there and does not chain to
// the viewport (`overscroll.contain`), so iOS does not bounce the whole page.
// The column is the containing block of an absolute element in it that has no
// other positioned ancestor, as the wrapper is for the content (`wrapper`).
const column = [
	'relative shrink-0 min-w-0',
	overscroll.contain,
	'overflow-x-hidden overflow-y-auto',
]

// The card of the aside (`SidebarLayoutAside`) has the surface of the content
// card in the inline layout, so text in the aside has the contrast that it has
// in the content. The gutter around it matches the gutter of the content. It
// grows to the height of the aside, and a taller card scrolls in the aside. A
// card that does not show takes no room, so an aside with nothing in view
// paints no surface and no gutter.
const asideCard = [omote.content.card, 'grow', 'my-2 me-2']

// The panel on the start edge holds the sidebar.
const panel = [
	...column,
	// The panel hides while the sidebar is offcanvas.
	'sidebar-offcanvas:hidden',
	// A mini sidebar sets the rail width; the panel follows it instead of
	// holding the size step open.
	'has-data-mini:w-fit',
	sidebarWidth,
]

// The hot zone shows in the inline layout while the sidebar is offcanvas.
const peek = ['absolute inset-y-0 start-0 z-30 w-2', 'hidden']

// The floating sidebar is a Sheet of `fit` width, and its body takes the width
// of the inline panel at each step.
const sheet = 'sm:top-0 sm:bottom-0'

// The floating sheet docks flush to the start edge. The sheet takes the
// logical `start` side, so its flush offset is a logical class too.
const flush = 'sm:start-0 sm:rounded-s-none'

const sheetBody = [flex.col, 'h-full', sidebarWidth]

// Portaled to the body, so it escapes the layout's stacking context and needs a
// ladder rung rather than a local `z-30` like the hot zone above
// (`floating.peek`). It is furniture of the floating sheet, so it takes the
// rung of the sheet. The sheet is not modal, and its box takes no press, so a
// press beside the panel gets to the buffer. It starts at the far edge of the
// floating sheet at each step.
const buffer = [sou.overlay, 'fixed top-0 bottom-0 w-10', dan.size.sidebar.edge]

// The scroller of the layout. It holds the content, so the header, the body,
// and the footer scroll in it. It has no padding: the sticky header sticks to
// the top of the padding box, so a top padding shows content above the stuck
// header. The gap of the inline card is a margin of the card (`content`). A
// margin of a flex item counts in the scroll size, so the gap below the card
// stays at the end of the scroll. In print, the wrapper does not scroll. While
// it scrolls and holds no control, it is a Tab stop, so it shows an inset ring.
//
// An absolute element of the content, such as an `sr-only` text, can have no
// positioned ancestor of its own. The wrapper is then its containing block, so
// the wrapper clips it and scrolls it. Without this, the containing block is
// the layout, which does not clip. Then an element below the fold makes the
// layout overflow, and the page or the box around the layout scrolls.
const wrapper = [
	flex.col,
	'relative',
	'flex-1',
	'min-w-0 min-h-0',
	'overflow-y-auto print:overflow-visible',
	...focus.inset,
]

// The content block is flat in the drawer layout and a card in the inline
// layout (`content`). Each sets `--surface-fill`, which the sticky
// header reads. In the inline layout, while the sidebar is offcanvas, no panel
// is at the start edge, so the card takes a start gap too.
//
// The block is the main landmark and the target of the skip link. It takes the
// focus only from the skip link, and it is not a control, so it shows no focus
// ring (WCAG 2.4.7 is for a control). The next Tab shows the focus in the
// content.
const content = [
	flex.col,
	'grow',
	'outline-none',
	// The padding follows the nearest density scope.
	space.shell.x,
	space.shell.bottom,
]

// The padding follows the nearest density scope. A header with `stickyHeader`
// sticks in the inline layout only. In the drawer layout, the navbar
// is above the scroller, and the header scrolls with the content. Each layout
// renders its own header, so a header in a nested layout does not stick.
//
// The bottom 4 px of the gap below the header is a margin, not padding
// (`space.shell.header`). An outset focus ring (`sen.focus.ring`) goes 4 px
// out of its element, so the ring of the first element of the body is in
// that margin. The fill of a sticky header is in the padding box only, so it
// does not paint over the ring. The scroll padding of the scroller counts the
// margin (`useLayoutBars`), so an element that scrolls into view stops with
// its ring in the margin too.
const header = [flex.row, 'shrink-0', space.shell.header]

// The position, the layer, and the fill of a header with `stickyHeader` at
// each layout. The header sticks in the inline layout only, and there it
// takes the fill of the content and a layer over the content that scrolls
// under it. In the drawer layout it is static. A layer and a fill there only
// paint over the ring of the first element of the body.
const sticky = {
	drawer: ['static', 'z-auto', 'bg-transparent'],
	inline: ['sticky', 'z-20', 'bg-(--surface-fill)'],
} as const

// The body grows into the free height of the content region, so the footer
// sits at the bottom of a short page. It scrolls with the content.
const body = 'flex-1'

// The skip link is first in the tab order. It is visually hidden until it has
// the focus. Then it floats at the top center of the viewport, over the
// navbar and the sticky header, on the surface of a popover, and it drops in when the
// reader allows motion. The `not-focus` variant outranks `fixed`, so the link
// is fixed only while it has the focus.
const skip = [
	'fixed inset-x-0 top-5 z-40 mx-auto w-fit',
	'not-focus:sr-only',
	kasane.rounded.full,
	omote.popover,
	'shadow-lg',
	'focus:motion-safe:animate-drop-in',
]

// The classes of each part that changes with the layout, for the drawer and
// the inline values, are the `layout` axis of the part. Each value of a table
// writes the same properties on the same selectors (CONVENTIONS §5.9). A part
// that only shows in one layout takes a table of `narabi.offcanvas`.
const top = { drawer: space.shell.top.none, inline: space.shell.top.inline } as const

export const k = defineKata({
	base: layout,
	responsive: { layout: { drawer: 'flex-col bg-white', inline: 'flex-row bg-zinc-100' } },
	slots: {
		navbar: { base: navbar, responsive: { layout: offcanvas.drawer.block } },
		panel: { base: panel, responsive: { layout: offcanvas.inline.block } },
		// The aside on the end edge. Its content takes its own width. While it
		// scrolls, it is a tab stop, so it shows an inset ring. It is a flex
		// column, so a card fills its height.
		aside: {
			base: [...column, 'flex-col', ...focus.inset],
			responsive: { layout: offcanvas.inline.flex },
			slots: { card: asideCard },
		},
		actions,
		floating: {
			slots: {
				peek: {
					base: peek,
					responsive: {
						layout: { drawer: 'sidebar-offcanvas:hidden', inline: 'sidebar-offcanvas:block' },
					},
				},
				sheet: [sheet, flush],
				body: sheetBody,
				buffer: { base: buffer, responsive: { layout: offcanvas.inline.block } },
			},
		},
		content: {
			base: content,
			responsive: {
				layout: {
					drawer: [
						omote.content.flat,
						space.shell.headless.none,
						'my-0 me-0 sidebar-offcanvas:ms-0',
					],
					inline: [
						omote.content.card,
						space.shell.headless.inline,
						'my-2 me-2 sidebar-offcanvas:ms-2',
					],
				},
			},
			slots: {
				wrapper,
			},
		},
		header: {
			base: header,
			responsive: { layout: top },
			/** A header with `stickyHeader` sticks to the top of the scroller in the inline layout (`sticky`). */
			stickyHeader: { true: 'top-0', false: '' },
			compound: [
				{ stickyHeader: true, layout: 'drawer', class: sticky.drawer },
				{ stickyHeader: true, layout: 'inline', class: sticky.inline },
			],
			slots: {
				/** The actions in the header, which show in the inline layout only. */
				actions: { base: actions, responsive: { layout: offcanvas.inline.flex } },
			},
		},
		body,
		footer: 'shrink-0',
		skip,
	},
})
