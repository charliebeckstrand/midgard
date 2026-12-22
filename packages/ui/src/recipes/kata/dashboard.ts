/**
 * Dashboard kata: the unit of the dashboard module. The root slot is the canvas,
 * and the other slots are the tile chrome, the drag grip, the resize splitters,
 * and the landing placeholder. The widgets inside a tile keep their own kata.
 * A call of the unit gives one memoized string for each slot, so a tile passes
 * one string to `cn` for each part on each render.
 */
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, ji, kasane, narabi, omote, sen, ugoki } from '../kiso'

const { grab } = hannou
const { flex, touch } = narabi
const { forced } = sen
const { rounded } = kasane

/**
 * The column guides in edit mode: a hairline on each interior column boundary,
 * at the center of a gutter. A layer inset by half a gutter carries them, so no
 * guide draws on the outer edge of the board. The root sets the gutter and the
 * column count as CSS variables, because both are props.
 *
 * Forced colors remove a gradient background. Under forced colors the layer
 * therefore takes no adjust, and it draws the hairlines in `GrayText`.
 */
const guides = [
	"before:pointer-events-none before:absolute before:content-['']",
	'before:inset-[calc(var(--dashboard-gap)/2)]',
	'before:bg-size-[calc((100%+var(--dashboard-gap))/var(--dashboard-columns))_100%]',
	'before:bg-position-[calc(var(--dashboard-gap)/-2)_0]',
	...mode(
		'before:bg-[linear-gradient(to_right,var(--color-zinc-100)_1px,transparent_1px)]',
		'dark:before:bg-[linear-gradient(to_right,var(--color-zinc-800)_1px,transparent_1px)]',
	),
	'forced-colors:before:forced-color-adjust-none',
	'forced-colors:before:bg-[linear-gradient(to_right,GrayText_1px,transparent_1px)]',
]

/**
 * The canvas: a CSS grid whose rows the root sizes from the container width. The
 * root is the inline-size container that the row unit reads.
 */
const canvas = {
	base: ['relative grid'],
	editable: { true: guides, false: '' },
}

/**
 * The paint of a tile that takes the height of its content: at least that
 * height, and no size containment. It passes the shelf paint of the re-pack, in
 * the inline style and in the first paint rules. In the saved layout, each row
 * of the board has a fixed height, so it changes nothing there.
 */
const fit = 'min-h-auto! contain-none!'

/** The paint of {@link fit}, for a tile whose widget stamps `data-content-height`. */
const claim = 'has-data-content-height:min-h-auto! has-data-content-height:contain-none!'

/**
 * The positioned shell of a tile. The shell carries the grid area and the half-gap
 * inset; the card inside it carries the chrome. A lifted tile sits above the rest.
 *
 * A tile with `fitContent` takes the height of its content, and so does a tile
 * whose widget stamps `data-content-height` on its root, such as a chart with a
 * ratio. The widget stamps it in render, so the first paint has the final height.
 * A held tile, under `lazy` or `active`, takes neither, and keeps the size of its cell.
 *
 * A gliding tile (`data-gliding`) sits at z-index 20. It is over the chrome of the
 * later tiles at 10, and under the lifted tile at 30. A dropped tile has lost its
 * raise, so without it the later tiles paint over the glide.
 */
const tile = {
	base: 'relative min-h-0 min-w-0 data-gliding:z-20',
	height: { cell: '', claim, fit },
	lifted: { true: 'z-30', false: '' },
}

/**
 * The card of a tile: a column of the header row and the content box. A movable
 * card in edit mode shows a dashed outline. The grip is its drag surface, so the
 * card keeps touch scrolling. A dragged card takes a shadow, and under forced
 * colors the solid outline of a lift.
 *
 * A widget that fails never gives its controls their state, so the card then
 * hides the controls of the widget in the header row. They do nothing, so they
 * must not stay beside the error.
 */
const card = {
	base: [
		flex.col,
		'relative size-full min-h-0',
		'[&:has([data-slot=dashboard-tile-error])_[data-slot=dashboard-tile-widget-actions]]:hidden',
	],
	editable: {
		true: ['select-none', 'outline-dashed', ...mode('outline-zinc-300', 'dark:outline-zinc-700')],
		false: '',
	},
	dragging: { true: ['shadow-xl', ...forced.lift.inset.held], false: '' },
}

/**
 * The header of a tile: the bar, then the description under it. It pads its
 * bottom edge as a card header does, so the content keeps a gap below it.
 *
 * A widget with a fullscreen view of its own, such as a chart with its menu
 * button, marks its controls in the bar `data-own-fullscreen`. On a coarse
 * pointer, the header then hides the expand control of the tile, so the tile
 * shows one way to go large. The menu button of a chart shows only on a coarse
 * pointer, so on a fine pointer the expand control stays.
 *
 * An icon-only bare button has a pad around its glyph. The pad adds to the gap
 * of the bar, so the gap next to a button looks wider than the gap next to a
 * badge. A negative inline margin at each density step cancels the pad of the
 * button (`kata/button.ts`). Each item of the bar then shows the same gap, and
 * the hit area of the button stays the same.
 *
 * The gap of the bar is twice that negative margin at each density step
 * (`dan.gap.dashboard`), so two adjacent icon buttons touch edge to edge. On a
 * coarse pointer, their hit areas then overlap, and the later button takes all
 * of the overlap. The header therefore sets the gap of
 * `TouchTarget` to zero. Each hit area keeps to the width of its button, so
 * adjacent buttons get equal targets that do not overlap. The height keeps
 * the floor.
 */
const header = [
	'min-w-0',
	dan.space.box.bottom,
	touch.flush.x,
	'pointer-coarse:has-data-own-fullscreen:**:data-[slot=dashboard-tile-expand]:hidden',
	dan.space.dashboard.bare,
]

/**
 * The bar of the header: the grip, the lead, the actions, the controls of the
 * widget, and the standard controls of the tile. Each item centers on the line
 * of the title. A description goes under the bar, so it does not move the
 * controls off that line.
 */
const bar = [flex.row, 'min-w-0', dan.gap.dashboard]

/**
 * The lead of the bar: the title, then the hint button of the tile. It fills
 * the room before the actions. The title shrinks first, so a long title
 * truncates and the hint button stays next to its end. The gap is the gap of
 * the bar, because the hint button is a bare icon button with the same
 * negative margin as the buttons of the bar.
 */
const lead = [flex.row, 'min-w-0 flex-1', dan.gap.dashboard]

/**
 * A line of the header: the title or the description. It truncates on its
 * own. It is the trigger of the truncation reveal, so `block` restates its
 * display box over the `inline-flex` of the tooltip trigger.
 */
const line = 'block min-w-0 truncate'

/**
 * The title row of the expand dialog. It is the bar of a tile: the lead with
 * the title and the hint button, then the controls of the widget. It cancels the pad of each bare icon button and the touch gap, as
 * the header of a tile does. The description of the dialog is outside the row.
 */
const expandedTitle = [...bar, touch.flush.x, dan.space.dashboard.bare]

/** The hint button. It keeps its size while the title shrinks. */
const hint = 'shrink-0'

/**
 * The action row after the title block. Its gap is the gap of the header row,
 * so the controls of a widget and of the tile after it keep the same gap. It
 * keeps the height of a bare icon button with no control in it. A widget puts its own
 * controls in the row after hydration, so the row then keeps its height, and a
 * tile that takes the height of its content keeps the height of its first paint.
 */
const actions = [flex.row, 'shrink-0', dan.gap.dashboard, dan.size.button.row]

/**
 * The Clear control of the action row. A labeled button is taller than a bare
 * icon button, so it takes the block padding that gives it the height of the row.
 * The row and the content box below it thus keep their height when it shows.
 */
const clear = dan.space.button.row

/**
 * The content box. It fills the height that the header leaves. A widget taller
 * than the box scrolls inside it, so the tile never clips content without a way
 * to reach it. A widget that fills the box, such as a chart, shows no scrollbar.
 *
 * The box starts at the height of its content and grows into the room that the
 * header leaves. In a tile of fixed height, it fills that room, and it shrinks
 * under its content to scroll. In a tile that takes the height of its content,
 * the box takes that height. The same classes therefore serve both, and CSS
 * alone sets the height of a tile in the re-pack.
 *
 * The content box is the inline-size container of the widget. A container query
 * or a `cqi` unit in the widget therefore reads the tile, and not the board.
 *
 * The box has no padding, so a widget can put a control on its bottom edge,
 * such as the legend of a chart or the page bar of a grid. On a coarse pointer,
 * the hit area of such a control goes past the edge, and the box then scrolls
 * by that part. The box therefore keeps the hit areas in it (`touch.scroll`).
 */
const content = ['@container relative min-h-0 flex-auto overflow-auto', touch.scroll]

/**
 * The content box of an expanded tile, in its dialog. It takes the full width.
 * A widget that fills its box gets the room that the panel leaves. The panel
 * takes the full height of its align ({@link expandedPanel}), the body grows
 * into it, and the box fills the body. A widget that stamps
 * `data-content-height`, such as a chart with a ratio, takes the height of its
 * content, as in the tile. Its cap is 70% of the viewport or 40rem. The widget
 * thus lays out at the width of the dialog, and not in its shape on the board.
 *
 * The box is a grid of one row. The row stops at the cap, and a grid area has a
 * definite height. A chart taller than the cap thus shrinks to it, with no scroll.
 */
const expanded =
	'grid h-full w-full grid-rows-[minmax(0,1fr)] has-data-content-height:h-auto has-data-content-height:max-h-[min(70dvh,40rem)]'

/** The body of the expand dialog. It grows into the panel, so the box can fill it. */
const expandedBody = 'flex-1'

/**
 * The panel of the expand dialog. With a widget that fills its box, it takes
 * the full height of its align. With a widget that claims the height of its
 * content, it keeps the height of its content. As on the card of a tile, a
 * widget that fails hides its controls in the title row.
 */
const expandedPanel = [
	'not-has-data-content-height:h-full',
	'[&:has([data-slot=dashboard-tile-error])_[data-slot=dashboard-tile-widget-actions]]:hidden',
]

/** The error state of a tile: a centered message and a retry button. */
const error = [
	flex.col,
	'size-full items-center justify-center',
	dan.gap.scale.sm,
	'p-2 text-center',
]

/** The state of a spec tile whose kind no widget claims: a centered message. */
const missing = [flex.row, 'size-full justify-center p-2 text-center']

/**
 * The landing placeholder of a dragged tile. It takes the radius of the tile
 * card, which is a card of the `sm` step. Forced colors remove its fill, so it
 * then draws an outline.
 */
const placeholder = [
	'pointer-events-none',
	rounded.sm,
	...mode('bg-zinc-200/60', 'dark:bg-zinc-800/60'),
	forced.outline,
]

/**
 * The chip of a control that floats on the top corner of a tile that has no
 * header row: the grip at the start corner, and the menu button at the end
 * corner. Forced colors keep the alpha of a fill, so the chip takes an opaque
 * `Canvas` there, and the tile does not show through it.
 */
const floatingChip = [
	'absolute top-3 z-10 shadow-sm',
	...sen.border.default,
	...mode('bg-white/90', 'dark:bg-zinc-900/90'),
	'forced-colors:bg-[Canvas]',
]

/**
 * The drag grip. It has the box of a bare icon button, so the header row keeps
 * its height when edit mode swaps the controls of the tile for the grip. The
 * floating form sits on the corner of a tile that has no header row.
 */
const handle = {
	base: [
		flex.row,
		'shrink-0 justify-center',
		dan.size.button.icon,
		rounded.md,
		...grab.grip,
		...sen.focus.ring,
	],
	floating: { true: ['start-3', ...floatingChip], false: '' },
	// A lifted grip takes the violet focus ring of a lift. The tile shell keeps its
	// own raise, because the z-10 of the kiso raise ties with the chrome of the
	// later tiles.
	dragging: { true: sen.focus.lifted.outline, false: '' },
}

/**
 * The menu button of a tile in edit mode, which moves and resizes the tile with
 * no drag. In the header row it is one of the controls of the tile. The
 * floating form sits on the end corner of a tile that has no header row.
 */
const menu = {
	base: '',
	floating: { true: ['end-3', ...floatingChip], false: '' },
}

/**
 * A resize splitter on one edge of a tile. The bar shows on hover, focus, and
 * drag. Where the primary pointer is coarse, the bar stays in view, because a
 * touch screen matches no hover, and a tap matches no focus-visible.
 *
 * The reader sees the bar only by its background, which forced colors remove.
 * The bar then paints in `CanvasText`, as the shape of a resize grip does.
 *
 * Auto margins center the bar of an edge in its strip. Thus the offset of the
 * bar follows its size, and no class states half of the size.
 *
 * An edge drags along one axis, so it keeps the pan of the other axis
 * (`hannou.drag`). The corner drags along both axes, so it takes each pan.
 */
const resize = {
	base: [
		'absolute z-10 select-none',
		"after:absolute after:rounded-full after:opacity-0 motion-safe:after:transition-opacity after:content-['']",
		'hover:after:opacity-100 focus-visible:after:opacity-100 data-resizing:after:opacity-100',
		'pointer-coarse:after:opacity-100',
		...mode('after:bg-zinc-400', 'dark:after:bg-zinc-600'),
		'forced-colors:after:bg-[CanvasText]',
		...sen.focus.ring,
	],
	edge: {
		e: [
			'inset-y-0 end-0 w-2 cursor-ew-resize',
			...hannou.drag.horizontal,
			'after:inset-0 after:m-auto after:h-8 after:w-[3px]',
		],
		s: [
			'inset-x-0 bottom-0 h-2 cursor-ns-resize',
			...hannou.drag.vertical,
			'after:inset-0 after:m-auto after:w-8 after:h-[3px]',
		],
		se: [
			// The corner sits at the end edge, so a right-to-left tile slants the cursor the other way.
			'bottom-0 end-0 size-3 cursor-nwse-resize rtl:cursor-nesw-resize touch-none',
			'after:bottom-[3px] after:end-[3px] after:size-1.5',
		],
	},
}

/** The chip that shows the span of a tile while it resizes. */
const readout = [
	'pointer-events-none absolute bottom-3 end-3 z-30',
	rounded.md,
	'px-2 py-1',
	ji.size.xs,
	'tabular-nums',
	'shadow-sm',
	...sen.border.default,
	...omote.bg.surface,
	...mode('text-zinc-700', 'dark:text-zinc-300'),
]

export const k = defineKata(
	{
		...canvas,
		slots: {
			tile,
			card,
			header,
			bar,
			lead,
			line,
			hint,
			expandedTitle,
			actions,
			clear,
			content,
			expanded,
			expandedBody,
			expandedPanel,
			error,
			missing,
			placeholder,
			handle,
			menu,
			resize: {
				slots: {
					handle: resize,
					readout,
				},
			},
		},
		defaults: { editable: false, height: 'cell', lifted: false, dragging: false, floating: false },
	},
	// Motion transition configs, applied imperatively (`animate()` in
	// `use-dashboard-flip.ts`), never passed to `cn`.
	{ motion: { glide: ugoki.glide } },
)
