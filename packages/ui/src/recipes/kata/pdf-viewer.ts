/**
 * PDF-viewer kata: the unit of the `<PdfViewer>` chrome. The slots are, in
 * order:
 *
 * - The `toolbar`.
 * - The magnifier's `settings` dialog.
 * - The collapsible `sidebar`, the `thumbnails` rail, and each `thumbnail`.
 * - The search panel of the toolbar.
 * - The `viewport`, with its `page` frame, the `text` layer, the magnifier `lens`, the
 *   `highlights` layer with each `region`, and the `search` layer with each `hit`.
 */
import type { VariantProps } from '../../core/recipe'
import { colors, defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, narabi, omote, sen, sou, ugoki } from '../kiso'

const { cursor } = hannou
const { text } = iro
const { size } = ji
const { rounded, travel } = kasane
const { flex, offcanvas, touch } = narabi
const { bg, rail } = omote
const { border, focus, forced, ring } = sen
const { css } = ugoki

// The page image and every layer drawn over it must sit in the same place, so the centering
// has one home: the rotation half of the same invariant is the `transform` string
// `usePdfViewerPageScale` computes once.
const centered = 'absolute top-1/2 left-1/2 origin-center'

// The box of a thumbnail tile: the frame over the label. `w-full`, because a button sizes to
// its content even as a flex container. A tile with no image yet would then shrink its frame
// to the width of nothing, and grow when the image lands.
const tile = [flex.col, 'items-center', 'w-full', dan.gap.scale.sm]

/** Translucent per-color wash: the soft fill of a Badge or a Button. */
const fill = {
	zinc: 'bg-zinc-500/15',
	red: 'bg-red-500/15',
	amber: 'bg-amber-500/15',
	green: 'bg-green-500/15',
	blue: 'bg-blue-500/15',
}

/** The per-color edge: the outline ring of a Badge or a Button. */
const edge = {
	zinc: mode('ring-zinc-800', 'dark:ring-zinc-600'),
	red: mode('ring-red-600', 'dark:ring-red-700'),
	amber: mode('ring-amber-500', 'dark:ring-amber-600'),
	green: mode('ring-green-600', 'dark:ring-green-700'),
	blue: mode('ring-blue-600', 'dark:ring-blue-700'),
}

/**
 * The wash of the selected region: the doubled rung of the fill.
 *
 * A heavier stroke alone did not carry it. At 15% over printed ink the fill is
 * near-invisible either way, so the only thing distinguishing the selection was
 * one pixel of ring.
 */
const activeFill = {
	zinc: 'bg-zinc-500/30',
	red: 'bg-red-500/30',
	amber: 'bg-amber-500/30',
	green: 'bg-green-500/30',
	blue: 'bg-blue-500/30',
}

/**
 * The wash of a search match. A match is text that the reader looks for, so its wash must keep
 * the ink under it legible: gray body ink of 7:1 on the paper keeps 4.5:1 under it in each
 * color, over bare paper. The 30% rung of a selected region misses that limit in red, so each
 * match takes the 25% rung in each color. A match over a highlighted region adds its wash to the
 * wash of the region, so the ink there has less contrast.
 */
const matchFill = {
	zinc: 'bg-zinc-500/25',
	red: 'bg-red-500/25',
	amber: 'bg-amber-500/25',
	green: 'bg-green-500/25',
	blue: 'bg-blue-500/25',
}

/**
 * The bar under the current search match: a 2 px bar in the 700 rung of the match color,
 * directly under its box.
 * A heavier wash over the ink faded gray text under 3:1, so the current match takes the
 * {@link matchFill} of each other match, and the bar marks it. The page image is white paper in
 * each theme, so the bar takes one rung, with 3:1 or more on the paper in each color.
 */
const currentMatchBar = {
	zinc: 'after:bg-zinc-700',
	red: 'after:bg-red-700',
	amber: 'after:bg-amber-700',
	green: 'after:bg-green-700',
	blue: 'after:bg-blue-700',
}

export const k = defineKata({
	base: ['relative', flex.col, 'overflow-hidden', bg.surface, border.default],
	/**
	 * `width` fills the height of the host. Without this the root sits at `height: auto` in
	 * its host's box and grows to its content instead of filling it. In a host with no height,
	 * the percentage resolves to `auto`, and the aspect ratio of the pane gives the height.
	 */
	fit: { page: '', width: 'h-full min-h-0' },
	slots: {
		body: ['flex flex-1 min-h-0'],
		// The bar keeps one row at each width. When it is narrow, it scrolls on
		// the inline axis, and the edge with more controls behind it fades. The
		// padding is inside the scroll container, so the wheel scrolls the bar at
		// each point of its height.
		toolbar: {
			base: [flex.row, 'flex-nowrap justify-between', dan.gap.scale.xs, 'px-2 py-1.5', ...rail],
			slots: {
				// The frame holds the border. The rail masks its whole box, so a border
				// on the rail fades at each edge.
				frame: ['border-b', border.color.default, 'shrink-0'],
				section: [flex.row, 'shrink-0', dan.gap.scale.xs],
				/**
				 * The page picker and the page count. While the document opens, the group keeps the
				 * box of a count of one digit, because most documents have fewer than ten pages. Its
				 * content does not show, and one skeleton fills the box.
				 */
				navigation: {
					base: 'relative',
					opening: { true: 'invisible', false: '' },
				},
				/**
				 * The page picker: a bare Listbox, so it takes the width of its number and its glyph. A
				 * bare control draws no focus ring, so the frame draws one. It has no inset either, so it is
				 * one line high. On a coarse pointer, the frame grows to the touch floor, and its margin
				 * takes the growth back, so the bar keeps its height.
				 */
				picker: [
					'w-auto',
					'tabular-nums',
					rounded.md,
					focus.outline,
					'pointer-coarse:*:data-[slot=control-frame]:min-h-11',
					'pointer-coarse:*:data-[slot=control-frame]:-my-2.5',
				],
				/** The skeleton of the whole group while the document opens. It shows in the hidden group. */
				skeleton: ['visible absolute inset-0 h-auto'],
				total: [size.sm, text.muted, 'tabular-nums select-none whitespace-nowrap'],
				// The glyph of the thumbnail control while the rail is open: the rail
				// glyph where the rail is pinned, and the Sheet glyph elsewhere.
				glyph: {
					slots: {
						rail: { responsive: { offcanvas: offcanvas.inline.block } },
						sheet: { responsive: { offcanvas: offcanvas.drawer.block } },
					},
				},
			},
		},
		settings: {
			slots: {
				/**
				 * The magnifier's config dialog. `Dialog` owns the panel and `Stack` the column inside it,
				 * so `settings.group` and `settings.options` are only what the choice groups need.
				 *
				 * `settings.group` is one captioned group.
				 *
				 * `Fieldset` puts `pt-4` under its legend. That is the right rhythm for a column of
				 * full-width fields, and too much air over a single row of short options.
				 */
				group: ['[&>legend+*]:pt-2'],
				/**
				 * The options of one group, in a row.
				 *
				 * A `RadioGroup` stacks its fields, and a column is right where each option is a
				 * sentence. Here no option is longer than two words, and three stacked groups of them
				 * make the reader scroll a dialog that would otherwise fit.
				 *
				 * The `mt-0` is a fork, and reads as one: it reaches across to clear the adjacency
				 * margin that the `kata/toggle` group sets on every `ToggleGroup`. The honest fix is an
				 * `orientation` axis on `ToggleGroup`. `Rating` routed around the same missing
				 * affordance by hand-rolling `role="radiogroup"` on a span. That fix widens three
				 * public prop types, and so wants its own change rather than this one's.
				 */
				options: [
					flex.row,
					'flex-wrap',
					dan.gap.x.xl,
					dan.gap.y.sm,
					'[&>[data-slot=field]+[data-slot=field]]:mt-0',
				],
			},
		},
		/**
		 * The search panel: the field, the position of the current match, and the two steps, in
		 * one row. The field takes the free width, and the position keeps its own. Before a query,
		 * the field is alone in the row, and the steps are there only for more than one match.
		 *
		 * The position and the two steps are one group, `steps`, after the gap of the bar. The
		 * position has the padding of the `xs` stop on each side, and the steps touch it and each
		 * other. The glyph of a step is in the padding of its button, so the space from the
		 * position to the glyph of the first step is near to the gap of the bar plus the padding
		 * of the position: the space from the field to the position. The hit areas of the steps
		 * touch, so they do not overlap, and the pointer meets no dead space between them. The
		 * steps are at the `xs` stop, so their glyphs are near. A bare button is small, so a
		 * step has a floor of 26 px for a mouse. A finger needs more room, so a step is wider on a
		 * coarse pointer.
		 *
		 * The steps are bare buttons, which are muted at rest and strong on hover. The position next
		 * to them is muted too, so a muted step looks disabled. Thus `pair` gives both steps the
		 * strong color while the pointer is not on the pair. On the pair, that color goes, and the
		 * bare colors show: the step under the pointer is strong, and the other step is muted.
		 * `not-hover` also matches each device with no hover, where a tap can leave `:hover` on.
		 */
		search: {
			slots: {
				bar: [flex.row, dan.gap.scale.md, 'w-80 max-w-full'],
				field: ['min-w-0 flex-1'],
				steps: [flex.row, touch.flush.x],
				pair: [flex.row, 'not-hover:*:text-zinc-950', 'dark:not-hover:*:text-white'],
				step: ['min-h-6.5 min-w-6.5 pointer-coarse:min-w-8'],
				count: [
					size.sm,
					text.muted,
					dan.space.scale.px.xs,
					'tabular-nums select-none whitespace-nowrap',
				],
			},
		},
		sidebar: {
			// The width is the custom property that the resize handle writes. Its fallback is the
			// default width, so the server render and the first paint have it. The end padding is
			// the 8px gutter where the handle starts. It keeps the handle off the scrollbar of the list,
			// which is at the end edge of the list.
			//
			// The rail does not clip its overflow, so the hit area of the handle can go past the
			// border. The root of the viewer clips the rail when it slides off.
			base: [
				'relative flex-col shrink-0 w-(--pdf-viewer-rail,240px) min-h-0 pe-2',
				'border-e',
				border.color.default,
			],
			/**
			 * The slide, and only for a change the reader made.
			 *
			 * Where the rail starts is derived from the page count, and that count arrives with the
			 * document. The pdf.js parser has to read the file before it can say how many pages
			 * there are. A rail that slid in at that moment read as something arriving late, rather
			 * than as the viewer's own furniture. It is furniture, so it is simply there. A press on
			 * the toolbar's toggle is a change the reader made, and that one travels.
			 *
			 * The duration and the curve are behind `motion-safe:` too. A duration alone gives a
			 * transition to each property, because `transition-property` is `all` by default. Under
			 * reduced motion, the rail then slid with no `transition-[margin]`.
			 */
			animates: {
				true: 'motion-safe:transition-[margin] motion-safe:duration-150 motion-safe:ease-in-out',
				false: '',
			},
			// The margin on the start side, so the rail leaves toward its own edge in
			// either direction.
			open: { true: '', false: '-ms-(--pdf-viewer-rail,240px)' },
			// The rail shows only where it is pinned. The `offcanvas` axis holds the
			// thumbnails layout, so the CSS shows the rail from the first paint. It is
			// not the `layout` axis of the thumbnails, the list or the grid.
			responsive: { offcanvas: offcanvas.inline.flex },
			slots: {
				header: [
					flex.row,
					dan.gap.scale.xs,
					'px-3 py-2',
					size.md,
					text.muted,
					'font-semibold',
					'shrink-0',
					'select-none',
				],
				/**
				 * The resize handle on the end edge of the rail. The border of the rail is the mark.
				 * The `::before` of the handle is a 1px line on that border, which shows the border
				 * stronger while the pointer is on the handle and during a drag.
				 *
				 * A coarse pointer has no hover, so there the `::after` draws a grip over the line,
				 * as the frame of a docs example does. The grip has an odd width, so it centers on
				 * the 1px line at whole pixels: it starts at `start-1.5`, 2px before the line at `start-2`.
				 *
				 * The box is the hit area and the box of the focus ring: the full height of the rail,
				 * and 24px wide (WCAG 2.5.8). It starts at the gutter, which is the end padding of
				 * the rail, and goes 16px past the border, over the padding of the viewport, which is
				 * `p-4`. So it covers no part of the list or its scrollbar.
				 *
				 * The handle drags along the x axis, so it keeps the vertical pan (`hannou.drag`).
				 */
				handle: [
					'absolute inset-y-0 -end-4 z-10 w-6',
					'cursor-col-resize',
					...hannou.drag.horizontal,
					"before:absolute before:inset-y-0 before:start-2 before:w-px before:content-['']",
					...mode(
						'hover:before:bg-zinc-400 data-dragging:before:bg-zinc-400',
						'dark:hover:before:bg-zinc-600 dark:data-dragging:before:bg-zinc-600',
					),
					'forced-colors:hover:before:bg-[CanvasText] forced-colors:data-dragging:before:bg-[CanvasText]',
					"after:absolute after:top-[calc(50%-1rem)] after:start-1.5 after:hidden after:h-8 after:w-[5px] after:content-['']",
					'pointer-coarse:after:block',
					sen.grip,
					...sen.focus.ring,
				],
			},
		},
		thumbnails: {
			layout: {
				list: [
					flex.col,
					'basis-0 grow shrink min-h-0',
					dan.gap.scale.sm,
					// The end padding is 8px less than the start padding, because the rail adds the
					// 8px gutter of its resize handle after it. The tiles thus have 16px on each side.
					// The top padding holds the ring of the current page (`thumbnail.mark`), which the
					// scroll box would clip at the first tile.
					'overflow-y-auto ps-4 pe-2 pt-1 pb-4',
				],
				// The padding holds the ring of the current page (`thumbnail.mark`), which the body
				// of the Sheet, the scroll box, would clip at the tiles of its edges. It is 8px, so the
				// rounded corners of the body (4px) do not cut the corner of the ring.
				grid: ['grid grid-cols-2 p-2', dan.gap.scale.sm],
			},
			slots: {
				/**
				 * The message of a rail with no pages, which takes the place of the tiles after a load
				 * that failed. In the sidebar, its text aligns with the text of the header.
				 */
				empty: {
					base: [size.sm, text.muted],
					layout: { list: 'px-3', grid: '' },
				},
			},
		},
		thumbnail: {
			/**
			 * The button of a tile. Its scroll margin holds the ring of the current page
			 * (`mark`), so a scroll of the rail to the tile does not clip the ring.
			 */
			base: ['group/thumb', ...tile, 'bg-transparent', 'outline-none', 'scroll-my-1', ...cursor],
			slots: {
				/** The box of a tile while the document loads: a tile with no button. */
				placeholder: tile,
				/**
				 * The box of the page. A white page on the white rail of light mode has no edge, so the
				 * shadow draws one. The tile sets the ratio of the page on the frame where the page
				 * gives its size, so the shadow follows the page. A page with no size, and a tile that loads,
				 * take the reserved page size of the viewer.
				 *
				 * The shadow is a box shadow, not a `drop-shadow` filter on the image. WebKit gives each
				 * element with a filter a compositing layer of its own, and a dimmed frame with such a
				 * child gets one too. With no filter, a tile paints in the layer of the Sheet that
				 * slides it in, as its label does. Forced colors remove a box shadow, so an outline
				 * keeps the edge there.
				 */
				frame: [
					// `min-h-0`: a box with a ratio and no clip takes the height of its content as
					// its least height, so an image taller than the ratio would grow the tile.
					'relative block w-full min-h-0',
					'shadow-sm',
					forced.outline,
					'opacity-50',
					'after:pointer-events-none after:absolute after:inset-0 after:ring-inset',
					'group-focus-visible/thumb:after:ring-4',
					'group-focus-visible/thumb:after:ring-focus-600 dark:group-focus-visible/thumb:after:ring-focus-500',
					'group-focus-visible/thumb:focus-hue',
					// Forced colors remove the ring, which is a box-shadow, and the thumbnail
					// sets `outline-none`. This inset outline marks the focused page there.
					'forced-colors:group-focus-visible/thumb:after:outline-solid forced-colors:group-focus-visible/thumb:after:outline-2',
					'forced-colors:group-focus-visible/thumb:after:-outline-offset-2 forced-colors:group-focus-visible/thumb:after:outline-[Highlight]',
					'group-focus-visible/thumb:opacity-75',
					'group-data-current/thumb:opacity-100',
					'group-hover/thumb:opacity-75',
					'group-data-current/thumb:hover:opacity-100',
				],
				/** The page image. It fills the frame, and keeps its own ratio where the page gives no size. */
				image: ['block w-full h-full object-contain'],
				/**
				 * The ring around the frame of the current page: a `Mark` that travels to the next
				 * current page. It is the gap ring of a mark on an image (`sen.ring.gap`), because
				 * a ring on or next to a white page would not show in dark mode. The frame thus does
				 * not clip. While it travels, it paints over the tiles that it crosses.
				 */
				mark: [
					'rounded-none bg-transparent dark:bg-transparent',
					...ring.gap,
					...mode('outline-zinc-950', 'dark:outline-white'),
					travel.over,
				],
				/**
				 * Fills the frame until the image of the page lands, so the tile has its final box. Only
				 * a tile in view of the rail pulses. A long document has a tile for each page, and a pulse
				 * restyles its tile in each frame, also where the rail clips the tile.
				 */
				skeleton: {
					base: ['block w-full h-full', bg.skeleton.base],
					pulse: { true: css.pulse, false: '' },
				},
				/**
				 * The row under the frame: the page number, and the mark after it. A rail with marks
				 * gives each row the height of the mark, an `xs` Badge, so a mark that comes or goes as
				 * the reader types does not move the tiles below it.
				 */
				caption: {
					base: [flex.row, dan.gap.scale.sm],
					marked: { true: 'min-h-6.5', false: '' },
				},
				label: [
					size.sm,
					text.muted,
					...mode(
						'group-data-current/thumb:text-zinc-950',
						'dark:group-data-current/thumb:text-white',
					),
					'tabular-nums select-none',
				],
			},
		},
		/**
		 * The scroll box of the page. It fills the pane, and its padding is the padding of the
		 * pane, so its content box is the content box of the pane.
		 */
		viewport: {
			base: [
				'absolute inset-0',
				'overflow-auto',
				'flex items-center-safe justify-center-safe',
				'p-4',
				// A tab stop while the page overflows. The scroll clips, so the ring is inset.
				focus.inset,
				// While a drag selects text, the space around the page takes no selection, so a drag
				// that leaves the page holds its end.
				'has-[[data-selecting]]:select-none',
			],
			/**
			 * Reserved gutter, only where a vertical scrollbar can come and go. Under
			 * `fit: 'width'` the page's height is a function of the width of the scroll box. A
			 * scrollbar appearing would therefore narrow the box, shorten the page, and remove
			 * itself. Under `'page'` the page at 100% fits, and reserving a gutter would waste it.
			 * A zoomed page overflows and gives the box scrollbars, but the page reads the
			 * container units of the pane, which a scrollbar does not change, so the page keeps
			 * its size.
			 */
			fit: { page: '', width: 'scrollbar-gutter-stable' },
			slots: {
				/**
				 * The box of the viewport. With a page frame, it is a size container that does not
				 * scroll, so the container units that fit the page ignore the scrollbars of the scroll
				 * box inside it. With a message and no frame, it grows to the height of the message.
				 */
				pane: {
					base: [
						'relative',
						'flex-1 min-w-0',
						'max-h-[1280px]',
						'box-content p-4',
						...mode('bg-zinc-100', 'dark:bg-zinc-900'),
					],
					framed: { true: '@container-size', false: '' },
				},
				/**
				 * The column of pages of a continuous scroll. The viewer keeps the place of the reader
				 * itself, because Safari has no scroll anchoring, so the browser must not also do it.
				 *
				 * `waiting` is server markup that must scroll to a later page first.
				 */
				column: {
					base: [
						flex.col,
						'items-center-safe',
						'w-full shrink-0',
						'gap-4 *:scroll-mt-4',
						'[overflow-anchor:none]',
					],
					waiting: { true: 'invisible', false: '' },
				},
				page: {
					base: [centered, 'shadow-lg', 'bg-white'],
					slots: {
						/** A page of a continuous scroll with no image: out of view, or before its image lands. */
						blank: ['block w-full h-full', 'shadow-lg', 'bg-white'],
						// A size container, so the page and the layers over it fill it in its container units.
						frame: ['relative shrink-0 @container-size'],
						// An `<output>` is inline, so `block` gives it the box of the frame.
						placeholder: ['block w-full h-full', bg.skeleton.base, css.pulse],
						// The message of a failed load or of a document with no pages sits on the gray
						// of the viewport, not on the page surface. The muted text of the page is 4.39:1
						// there, so the message takes the muted rung of the neutral wash, the same gray.
						empty: [flex.row, 'justify-center', 'w-full h-full', 'py-2', iro.on.wash.muted],
						/**
						 * The state of a load that failed. It fills the frame of the page that the load
						 * reserved, so the change from the loading page to the failure moves nothing. The
						 * dashed edge marks the place of a page that is not there. The box scrolls where a
						 * small frame cannot hold its content.
						 */
						failure: {
							base: [
								flex.col,
								'items-center justify-center-safe',
								dan.gap.scale.md,
								'w-full h-full',
								'overflow-auto',
								'p-6',
								'text-center',
								rounded.lg,
								'border border-dashed',
								...border.color.emphasis,
								...mode('bg-white/60', 'dark:bg-zinc-950/30'),
							],
							slots: {
								icon: ['size-8 shrink-0', text.muted],
								// The title and the detail, read as one alert.
								message: [flex.col, 'items-center', dan.gap.scale.xs, 'max-w-80'],
								title: [size.md, 'font-medium', text.default],
								detail: [size.sm, text.muted, iro.on.glass],
								actions: [flex.row, 'flex-wrap justify-center', dan.gap.scale.sm],
							},
						},
						magnifier: {
							slots: {
								/**
								 * Hover loupe. The lens is a fixed-size circular window. The stage inside it is a
								 * page-frame-sized box scaled about the pointer. The page copy it holds therefore
								 * needs no geometry of its own, beyond the transform the real page already wears.
								 *
								 * The lens is never interactive. It floats over the highlight regions, and a press
								 * has to reach the region rather than stop at the glass.
								 */
								lens: {
									base: [
										// A sou rung, not a local z-index: the lens portals to the body, so DOM order
										// decides nothing and the number is the whole contract. It is raised from inside
										// a viewer that is routinely itself inside a Drawer or Dialog, so it has to clear
										// `overlay`, and `lens` sits one above `float` besides, so a tooltip anchored to
										// the region being inspected cannot paint inside the loupe and hide the very
										// content the reader leaned in to read.
										sou.lens,
										'pointer-events-none overflow-hidden',
										'rounded-full',
										'shadow-2xl',
										...ring.line[1].inset,
										...mode('bg-white ring-zinc-950/20', 'dark:bg-zinc-950 dark:ring-white/20'),
									],
									/** The lens diameter for each step of `magnifier.size`: 144, 192 and 240 pixels. */
									diameter: { sm: 'size-36', md: 'size-48', lg: 'size-60' },
								},
								/**
								 * The copy of the page. Its top-left corner is at the center of the lens, so the
								 * rendered size of the lens sets the center, and the offset math needs no diameter.
								 */
								// biome-ignore lint/plugin/no-physical-side: the offset math moves the copy from its top left corner
								stage: ['absolute top-1/2 left-1/2 origin-top-left @container-size'],
							},
						},
						/**
						 * The text of the page: clear runs over the page image, for a selection. pdf.js
						 * makes the runs, and gives each one its place, its `--font-height` in points, its
						 * `--scale-x` and its `--rotate`. The layer gives `--pdf-point`, the size of a
						 * point on the page. `--min-font-size` is the smallest font that the browser
						 * draws: a run draws larger by it and scales back down.
						 *
						 * Forced colors do not change the page image, so they must not paint the runs over
						 * its ink.
						 */
						text: {
							base: [
								centered,
								// Only the runs take a selection. A drag over a hole between their tiles holds.
								'select-none',
								'peer overflow-clip leading-none tracking-normal text-transparent forced-color-adjust-none',
								'[text-size-adjust:none]',
								'selection:bg-blue-600/25 selection:text-transparent',
								'[&_:is(span,br)]:absolute [&_:is(span,br)]:z-1',
								'[&_:is(span,br)]:cursor-text [&_:is(span,br)]:whitespace-pre',
								'[&_:is(span,br)]:[transform-origin:0_0]',
								'[&_:is(span,br)]:text-[length:calc(var(--font-height)*var(--pdf-point)*var(--min-font-size))]',
								'[&_:is(span,br)]:[transform:rotate(var(--rotate,0deg))_scaleX(var(--scale-x,1))_scale(calc(1/var(--min-font-size)))]',
								// A line end has no ink, so it takes no wash.
								'[&_br]:selection:bg-transparent',
							],
							/**
							 * Whether the loupe is on. A hold on touch then opens the lens, so it must not
							 * also start a selection.
							 */
							loupe: {
								true: '[&_:is(span,br)]:select-text pointer-coarse:[&_:is(span,br)]:select-none',
								false: '[&_:is(span,br)]:select-text',
							},
						},
						// Region overlay. The layer is the page image's twin (same box, same
						// transform), so a region positioned in percentages of it lands on the same
						// ink at every zoom and rotation, with no per-region math.
						highlights: {
							base: [centered],
							/**
							 * The layer without `onActiveHighlightIdChange` is not `interactive`. Its regions are
							 * decoration inside an `aria-hidden` layer, so there is nothing to press. Every region
							 * still has its required `label`.
							 */
							interactive: {
								true: [
									// Over the text of a page, only a region takes the pointer. A drag that
									// selects text goes through the regions too.
									'peer-data-[slot=pdf-viewer-text-layer]:pointer-events-none',
									'*:pointer-events-auto',
									'peer-has-[[data-selecting]]:*:pointer-events-none',
								],
								false: 'pointer-events-none',
							},
							slots: {
								/**
								 * The name drawn over the selected region.
								 *
								 * It takes no pointer events, so on a dense page it stands over boxes the reader can
								 * still hover and press through it. `behind` is the part they see. The name
								 * goes faint over the box they point at. That is the page saying the press lands
								 * there, and not on the name.
								 *
								 * Both go on the panel's positioned wrapper (`surfaceClassName`), not on the panel.
								 * The panel's own entrance animates `opacity`, and motion writes that inline, where
								 * no class reaches it. On the wrapper the two opacities compose, so the name can go
								 * faint while its entrance still plays. The name rests in view, so it goes faint at
								 * once, with no fade (CONVENTIONS §5.14).
								 */
								label: {
									behind: { true: 'opacity-25', false: '' },
								},
								region: {
									/**
									 * The focus mark is the library's outset outline (`focus.ring`), as on a selected
									 * day or a swatch. A region is a mark on the ink, so a mark that grows inward
									 * covers the ink that it marks. The outline also keeps the focus off the
									 * box-shadow, which the selected stroke uses.
									 */
									base: ['absolute block', ...cursor, ...focus.ring, forced.image],
									color: edge,
									active: {
										/**
										 * The selected region: a heavier stroke, and lifted above its neighbors.
										 *
										 * The stroke is outset. A region is often one line of text high, and an inset
										 * stroke covered most of the ink in it. The outset stroke grows the box and
										 * keeps all of the ink visible under the wash.
										 *
										 * `z-10` matters on a dense page. Regions paint in document order. Without it, a
										 * later region overlapping the selected one covers the very emphasis that says
										 * which is selected.
										 *
										 * Under forced colors, the `Canvas` border of `forced.image` doubles too, because in
										 * a dark palette the outline does not show on the page image. Its margin doubles with
										 * it, so the border stays out of the ink.
										 */
										true: [
											...ring.line[2].outset,
											'z-10',
											'forced-colors:border-2 forced-colors:-m-[2px]',
										],
										/**
										 * A region that is not selected: a 1 px inset edge, and under the pointer the
										 * same stroke, doubled. `ring-inset` would also turn the selected stroke inward,
										 * so the selected region takes neither.
										 *
										 * A region is a control, and nothing else on the layer said so. The fill and the
										 * stroke are identical whether the boxes are pressable decoration beside a field
										 * list, or the navigable surface itself. A reader therefore had to press one to
										 * find out. The cursor already changes, but only a pointer user sees that, and
										 * only once they are over it.
										 *
										 * A width step rather than a color or a fill. The selected wash is what *selected*
										 * looks like, and a hover that previewed it would say the region is chosen a
										 * moment before it is. It is inset, inside the resting edge. The selection is
										 * the only state whose ring goes outside the box. A decorative layer never sees
										 * the hover: its layer takes no pointer events, so nothing there can be hovered.
										 *
										 * Under forced colors, the outline goes outside the box, so it does not cover the
										 * `Canvas` border of `forced.image`, which is also outside the marked ink.
										 */
										false: [
											...ring.line[1].inset,
											'hover:ring-2',
											'forced-colors:outline-offset-0',
										],
									},
									/** The neutral highlight of every other region while one is selected (see the last compound rule). */
									dimmed: { true: '', false: '' },
									compound: [
										...colors.map((color) => ({ color, active: false, class: fill[color] })),
										...colors.map((color) => ({ color, active: true, class: activeFill[color] })),
										/**
										 * Every *other* region, while one is selected: the same highlight in neutral.
										 *
										 * On a page carrying twenty-odd washes, making one heavier is not enough to
										 * pick it out: the eye still reads a field of color. Taking the *color* off
										 * the rest leaves exactly one thing colored.
										 *
										 * Only the color, though. These keep the zinc fill and ring, at
										 * the same weight as any resting region. A reader can therefore still see where
										 * every other field sits on the page. Blanking them would answer "which one is
										 * selected" by destroying the answer to "where is everything else".
										 *
										 * The ring writes both halves of its pair for a reason. The colors being
										 * overridden are light/dark pairs, and supplying only a base leaves the `dark:`
										 * half of the old color standing. The rule comes after the fills, so it wins.
										 */
										{ dimmed: true, class: [fill.zinc, ...edge.zinc] },
									],
								},
							},
						},
						/**
						 * The matches of the search. The layer is the twin of the page image, as the
						 * highlight layer is, so a match in percentages of it lands on its ink.
						 *
						 * The layer takes no pointer events. A match is a mark, not a control, and a press
						 * must reach the highlighted region under it.
						 */
						search: {
							base: [centered, 'pointer-events-none'],
							slots: {
								/**
								 * A match is a wash with no box edge. A highlighted region always has an edge, so
								 * the reader can tell a match from a region, also in the same color.
								 */
								hit: {
									/**
									 * Forced colors remove the wash, so an outline keeps each match, and the current
									 * match takes a heavier one. The match is on the page image, so it takes the
									 * two tones of `forced.image`, outside the ink, and the current match doubles both.
									 */
									base: ['absolute block', forced.outline, forced.image],
									/** The color of the wash (see the compound rules). */
									color: { zinc: '', red: '', amber: '', green: '', blue: '' },
									/**
									 * The current match takes a bar under its box (see the compound rules), and sits
									 * above its neighbors.
									 */
									current: {
										true: [
											'z-10',
											'after:absolute after:inset-x-0 after:top-full after:h-0.5',
											// The reveal scrolls the box and its scroll margin into view, so the margin
											// keeps the bar in view too. The page can turn, and the reveal adds the
											// margin on the screen axes, so the margin is on each side.
											'scroll-m-0.5',
											'forced-colors:outline-2 forced-colors:border-2 forced-colors:-m-[2px]',
										],
										false: '',
									},
									compound: [
										...colors.map((color) => ({ color, current: false, class: matchFill[color] })),
										...colors.map((color) => ({
											color,
											current: true,
											class: [matchFill[color], currentMatchBar[color]],
										})),
									],
								},
							},
						},
					},
				},
			},
		},
	},
})

/**
 * Recipe variant props for {@link PdfViewer}: the axes of its kata. The viewer
 * types its `fit`, the thumbnail `layout`, and the loupe `diameter` from them.
 */
export type PdfViewerVariants = VariantProps<typeof k>
