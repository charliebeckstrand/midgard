/**
 * Data-table kata: the sheet of the table chrome around `kata/table`. It styles
 * the sticky head, the toolbar, the sort controls, the column and row
 * drag-reorder, and the row-loading pulse. It is a plain object of class lists
 * and not a unit, because many files of the grid read it, and a cell reads its
 * classes with no call. The `resize.metrics` and `row.group.reveal.pad` classes
 * are stepped.
 */
import type { PaletteColor } from '../../core/recipe'
import { mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, narabi, omote, sen, ugoki } from '../kiso'

const { busy, cursor, disabled, fg, grab, turn } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex, touch } = narabi
const { backdrop, popover } = omote
const { border, focus, forced, ring } = sen
const { css, instant, spring } = ugoki

/**
 * The trailing padding (`pe-*`, the inline end) of each resizable header (a
 * header with `data-resizable`), so that its label clears the resize handle.
 * The table projects it onto the headers, so it overrides the density cell
 * padding at a higher specificity, with no `!important`. It is a stepped
 * class, so it takes the step of the nearest density scope, as the cell
 * padding does.
 *
 * The padding and the width of the handle (see `handle`) use the same ramp,
 * which is twice the inline cell padding (`dan.space.cell.x`) at each step.
 * The handle sits on the trailing edge, so its centered
 * grip lands one cell padding in from that edge. The header label and the body
 * values truncate at that line, so the grip meets the value and does not cut
 * through it.
 */
const resizeMetrics = [dan.space.resize.end]

/**
 * Opaque fill behind every sticky grid surface: the sticky header bar and the
 * frozen header/body cells alike. The rows and columns scrolling under them
 * therefore stay hidden. The fill must match the surface under the grid, or the
 * sticky cells show as a box of a different shade.
 *
 * It reads `--surface-fill`, which `omote.bg.surface` sets on a surface card and
 * on a flat dialog, sheet, or drawer. A dashboard tile is a surface card. With
 * no such surface around it, the grid sits on the content host of the sidebar
 * layout (`omote.content`), which sets the fill of its flat or card value. The
 * sticky headers of the layout read the same fill. With no host at all, the
 * grid takes the page ground.
 *
 * A glass surface (`omote.glass`) sets the fill to `transparent`. No opaque
 * color matches the glass, so the sticky cells paint no fill there, and a row
 * that scrolls under them shows through. Under forced colors, or when the
 * reader asks for less transparency, the glass sets an opaque fill, and the
 * sticky cells paint it.
 */
const hostSurface = mode(
	'bg-(--surface-fill,var(--color-white))',
	'dark:bg-(--surface-fill,var(--color-zinc-950))',
)

/**
 * The opaque fill of a part that floats over the cells: the editor that grows
 * past its cell. It is the fill of {@link hostSurface}, except on glass. There
 * that fill is transparent, so the part takes the opaque color that the glass
 * gives in `--surface-opaque`, and the cells under it do not show.
 */
const floatingSurface = mode(
	'bg-(--surface-opaque,var(--surface-fill,var(--color-white)))',
	'dark:bg-(--surface-opaque,var(--surface-fill,var(--color-zinc-950)))',
)

/**
 * The fill of {@link floatingSurface} on a lifted column or row, so the columns
 * or the rows that it slides over stay hidden behind it. A transparent `<th>` /
 * `<td>` let their text bleed through, and `opacity` could only soften, never
 * stop, that bleed. It is gated on the `data-[dragging]` state that the cells of
 * the column or the row carry.
 */
const draggingSurface = mode(
	'data-dragging:bg-(--surface-opaque,var(--surface-fill,var(--color-white)))',
	'dark:data-dragging:bg-(--surface-opaque,var(--surface-fill,var(--color-zinc-950)))',
)

/**
 * The 2px rule at the boundary of a frozen group: a full-height `::after` on
 * the boundary cell, which stays with the sticky cell (see `pinned.border`).
 * Forced colors remove the fill, so the rule paints the `shape` of `sen.forced`
 * on the `::after`.
 */
const pinnedRule = [
	"after:pointer-events-none after:absolute after:inset-y-0 after:w-0.5 after:content-['']",
	...mode('after:bg-zinc-950/10', 'dark:after:bg-white/10'),
	'forced-colors:after:bg-[CanvasText]',
]

/**
 * The layer of a group rail: a 2px full-height `::before` at the inline start of
 * the cell. The rail is not a cell border, so the cell rules of an `outline`
 * table do not hide it. Each rule paints its own edge, and the rail paints
 * inside the start rule. The side is logical, so a right-to-left grid draws the rail on
 * the right. The rail takes no room, so the content of a rail cell aligns with
 * the content of the other rows. Forced colors remove the fill, so the rail
 * paints the `shape` of `sen.forced` on the `::before`.
 *
 * A pinned cell is `sticky`, and that class wins over `relative` in the merge.
 * A sticky cell is also the containing block of the layer.
 */
const railLayer = [
	'relative',
	"before:pointer-events-none before:absolute before:start-0 before:inset-y-0 before:w-0.5 before:content-['']",
	'forced-colors:before:bg-[CanvasText]',
]

/**
 * The fill of a group rail, keyed by {@link PaletteColor}: the solid `-600`
 * shade, which reads over both light and dark surfaces. That shade matches the
 * underline of a column group (`rule.color` in `kata/grid-group`). Full
 * literals for Tailwind's scanner.
 *
 * The solid fill also covers the bottom rule of the cell (`--table-rule`, from
 * `kata/table`), so the rails of the rows in a group join as one bar.
 */
const railColor: Record<PaletteColor, string[]> = {
	zinc: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-zinc-600'],
	red: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-red-600'],
	amber: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-amber-600'],
	green: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-green-600'],
	blue: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-blue-600'],
	rose: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-rose-600'],
	violet: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-violet-600'],
	sky: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-sky-600'],
	orange: [...railLayer, 'before:-bottom-(--table-rule)', 'before:bg-orange-600'],
}

/**
 * The rail of a group that has no color: the same layer in a translucent gray,
 * the row analog of the neutral underline of a column group. The gray is
 * translucent, so the layer stops at the bottom rule of the cell. If it
 * covered the rule, the two alphas would add to a darker tick.
 */
const railNeutral = [...railLayer, ...mode('before:bg-zinc-950/5', 'dark:before:bg-white/10')]

/**
 * A utility column that takes the width of its content, with the content in
 * the center: the selection checkbox, the detail expander, and the row grip.
 * `w-px` shrinks the column against the auto-width data columns.
 */
const fitCell = 'w-px text-center align-middle leading-0'

/**
 * A reveal wrapper: a one-row CSS grid whose `track` tweens `1fr` (open) and
 * `0fr` (closed) on `data-open`. The content grows and shrinks to its height
 * with no JS measurement, which is reliable in a `<table>`, where a JS height
 * tween on a `<td>` is not. The track moves on the tempo of `ugoki.collapse`
 * (`css.collapse`), and only while motion is on. The `clip` sits between the track and the content: `min-h-0` lets the track
 * shrink past the content, and `overflow-hidden` hides what the collapse clips.
 * A box that hides its overflow scrolls, and a scroll box gives no minimum
 * width to its track, so the content does not widen its cell.
 */
const reveal = {
	track: [
		'grid',
		'grid-rows-[0fr]',
		'data-open:grid-rows-[1fr]',
		'motion-safe:transition-[grid-template-rows]',
		css.collapse,
	],
	clip: ['overflow-hidden', 'min-h-0'],
}

/**
 * An icon button in a column header, for layout only. The Button's `color`
 * prop gives the active accent. `idle` is the muted tint at rest, which the
 * button drops while it is active, so the tint does not override that color.
 */
const headerButton = {
	base: ['shrink-0'],
	idle: [text.muted, fg.hover],
}

/**
 * The hit area of a 20px header or row control, grown to 24x24 (WCAG 2.5.8)
 * by a centered, transparent `::before`. The box does not grow, so the glyph
 * and its optical `-ms` inset stay where they are.
 */
const hit = ['relative', "before:absolute before:-inset-1 before:content-['']"]

/**
 * A reorder grip, for a column or a row. The grab cursor follows the live drag
 * (`data-[dragging]`). The grip is muted at rest and tints on hover. Its focus
 * ring is `inset`, because the horizontal scroll wrapper of the table clips an
 * outset ring at its edge.
 */
const grip = [flex.inline, 'shrink-0', ...hit, focus.inset, ...grab.grip]

/**
 * The gap between the controls of a column header on a coarse pointer, such
 * as the sort button, the filter button, and the reorder grip. The gap is
 * 24 px, so a finger that aims at one control does not reach the next.
 *
 * The gap does not set `--touch-target-gap-x`, because a control at the edge
 * of a cell has the control of the next cell past the cell edge, and the space
 * there is the inline padding of the two cells. So the property is two times
 * the inline padding of a cell at each step (`dan.gap.touch.cell`). Each hit area
 * then goes at most to the cell edge, and two hit areas do not overlap.
 */
const headerRow = ['pointer-coarse:gap-x-6', dan.gap.touch.cell]

/**
 * The height of a row with a control of 24 px, such as a column header or a
 * group header, on a coarse pointer. The row is 44 px high, so the hit area of
 * 44 px of the control stays in the row and does not go into the next row.
 */
const coarseRow = 'pointer-coarse:h-11'

/**
 * A value of the phone layout, on each line below the title. The values wrap.
 * Each value moves up by the padding of the two cells, less 4px, so that 4px
 * stays between two lines.
 */
const phoneValue = [
	'self-center [:where(&)]:min-w-0',
	'[:where(&)]:max-w-full sm:[:where(&)]:max-w-none',
	'-mt-[calc(var(--grid-row-padding)-var(--spacing))]',
	'[:where(&)]:text-sm',
	'sm:[:where(&)]:[font-size:inherit] sm:[:where(&)]:[line-height:inherit]',
]

export const k = {
	// On the `<table>`: tabular figures. Each digit has the same width, so the
	// digits of a column align, and two values of the same length have the same
	// width. The autosizer reads only the rows that render (see
	// `createColumnSizer`), and a windowed body keeps those widths while it
	// scrolls. Thus an ID that scrolls in later fits the width of the IDs that the
	// autosizer read. The table also gives the block padding of a cell and the
	// height of a bare icon button to the spacers of a windowed body
	// (`GRID_ROW_PITCH`, `GRID_EXPANDER_ROW_PITCH`).
	table: ['tabular-nums', dan.space.cell.window, dan.size.button.window],
	wrapper: {
		// `isolate` scopes the grid's internal sticky/pinned z-indices to its own
		// stacking context: the frozen header rides `z-20` and the sticky header
		// `z-10`, which must layer among themselves but must not leak out to overlap
		// a host's sticky chrome. An example is a SidebarLayout's own `z-20` page
		// header the grid scrolls beneath (without isolation the grid's later-in-DOM
		// `z-20` frozen header wins the tie and paints over it). Portaled surfaces
		// (the column-manager dialog, context menus, tooltips) render at the body,
		// outside this context, so they still overlay the page.
		base: ['relative', 'isolate', flex.col, dan.gap.scale.sm],
		// `maxHeight="fill"`: the grid takes its parent's box instead of a fixed cap.
		// The wrapper stretches to the parent's height, and the scroll region
		// (`sticky.wrapper.fill`) flexes to the remainder under the toolbar/footer.
		// `min-h-0` lets each shrink below its content, which a flex child otherwise
		// refuses, so the windowed scroll container binds inside any CSS-sized parent.
		fill: 'h-full min-h-0 print:h-auto',
		// A window never grows past the screen. In a parent with no height, `fill`
		// and a percentage cap bind to nothing, so the scroll region shrinks to this
		// cap (`sticky.wrapper.base` has `min-h-0`) and the window still binds.
		window: 'max-h-dvh print:max-h-none',
	},
	sticky: {
		// The scroll container of the table.
		wrapper: {
			// `scrollbar-gutter: stable` reserves the scrollbar's track up front, so the
			// bar appearing on the first overflow (an infinite-scroll viewport-fill, a
			// grown row set) doesn't shrink the content width and reflow every column.
			// `min-h-0` lets the region shrink below its content when the grid has a
			// height (`wrapper.fill`, `wrapper.window`), which a flex child otherwise refuses.
			// A print renders each row (see `Grid`), so the region drops its cap and
			// its scroll, the inline `maxHeight` included.
			base: 'overflow-auto scrollbar-gutter-stable min-h-0 print:overflow-visible print:max-h-none!',
			// The scroller of a window that measures each row: a master-detail body, a
			// grouped body, or a flat body with a row that differed from the
			// estimate. The start anchor of the window holds the rows in view, so the
			// native scroll anchor stands down (see `useGridWindow`).
			windowed: '[overflow-anchor:none]',
			// Under `maxHeight="fill"`, the scroll region flexes to the height that the
			// toolbar and the footer leave (see `wrapper.fill`).
			fill: 'flex-1',
			// The scroller is a tab stop when no cursor moves through the rows (see
			// `GridScrollRegion`). The browser paints only its own outline, so the
			// wrapper takes the inset ring. Inset, because the edge of the grid clips
			// an outset ring.
			focus: focus.inset,
		},
		// Sticky header bar: an opaque fill so body rows tuck under it on a vertical
		// scroll. The fill matches the surface under the grid (see `hostSurface`): a
		// card or dialog that holds the grid, else the content host.
		head: ['sticky top-0 z-10', hostSurface],
		// The column row below a column-group band. Its cells stick at the band
		// height, which the grid measures into `--grid-band-height` on the `<thead>`.
		// The band sticks at the top edge, so the two rows stack and do not overlap.
		// The row selector outranks the `top-0` of each cell, and a pinned cell
		// keeps its inline-start or inline-end offset.
		stack: '[&>th]:top-(--grid-band-height)',
	},
	pinned: {
		// Frozen data cell: opaque surface so the scrolling columns don't show
		// through, lifted just above the center cells (below the z-10 sticky head,
		// so a vertical scroll still tucks pinned cells under it). The fill matches
		// the surface under the grid (see `hostSurface`); the inline-start or
		// inline-end offset is an inline style summed from the sized widths.
		cell: ['sticky z-[1]', hostSurface],
		// Frozen header cell: above the sticky head so the top corner stays on top.
		// Shares the sticky header's fill (see `hostSurface`), so the pinned header
		// and the header bar paint one color.
		head: ['sticky z-20', hostSurface],
		// Edge border on a frozen group's scroll-facing boundary: a 2px rule at the
		// inline end of a start (left) group's innermost column, and at the inline
		// start of an end (right) group's. The edges are logical, so a right-to-left
		// grid mirrors them. Only that boundary column carries it (see
		// `pinnedClassName`), so a stack of pinned and/or locked columns shows one
		// rule, not one per column. Drawn as an `::after` overlay, not a CSS
		// `border`: the table collapses borders (`border-collapse: collapse`), so a
		// real cell border joins the table grid and scrolls away with the overflow
		// instead of staying on the frozen column. The overlay rides the sticky cell
		// and holds: the same reason the edge cue below is a box-shadow.
		// `inset-y-0`/`w-0.5` make a 2px full-height rule at the inner edge;
		// `pointer-events-none` keeps it inert.
		border: {
			end: [...pinnedRule, 'after:end-0'],
			start: [...pinnedRule, 'after:start-0'],
		},
		// Separating shadow at a frozen group's inner edge, cast toward the scroll.
		// A box-shadow offset is physical, so the `rtl:` forms mirror it.
		edge: {
			start: [
				'shadow-[1px_0_3px_rgba(0,0,0,0.08)]',
				'dark:shadow-[1px_0_3px_rgba(0,0,0,0.5)]',
				'rtl:shadow-[-1px_0_3px_rgba(0,0,0,0.08)]',
				'dark:rtl:shadow-[-1px_0_3px_rgba(0,0,0,0.5)]',
			],
			end: [
				'shadow-[-1px_0_3px_rgba(0,0,0,0.08)]',
				'dark:shadow-[-1px_0_3px_rgba(0,0,0,0.5)]',
				'rtl:shadow-[1px_0_3px_rgba(0,0,0,0.08)]',
				'dark:rtl:shadow-[1px_0_3px_rgba(0,0,0,0.5)]',
			],
		},
	},
	// The toolbar region above the table (see `GridToolbar`, the single home for
	// the grid's above-table controls). A vertical stack of the top control row and,
	// while a row is selected, the batch-action row beneath it.
	toolbar: {
		// The toolbar is its own size container, as the footer is. The top row then
		// follows the width that the grid has (a dashboard tile, a dialog, a page),
		// not the viewport.
		base: ['@container', flex.col, dan.gap.scale.sm],
		// Top row: the quick-search field at the start, the column-manager trigger at
		// the end. Stacks in a narrow grid, then lays out as a row from `@lg`.
		bar: [flex.col, dan.gap.scale.sm, '@lg:flex-row', '@lg:items-center'],
		// Column-manager cluster: pushed to the row's end from `@lg` so it sits
		// across from the search field. The toolbar applies it only when no consumer
		// content renders, because two auto margins in one row share the free space.
		actions: '@lg:ms-auto',
		// The consumer's own content, pushed to the end the same way. It sits ahead
		// of the tools, so with both present the free space opens once (here) and
		// the two clusters stay together at the row's end.
		content: '@lg:ms-auto',
	},
	// The phone layout (`phoneColumns`), below the first breakpoint. Each row is a
	// flex box in place of a table row, or a grid with a picture (see `lead`). The classes are on the same elements that
	// the table has, so no element mounts twice, and the first paint is right.
	// From `sm`, each class goes back to the table. A margin, an `order`, and a
	// flex size do nothing on a table cell, so they need no class to go back.
	phone: {
		// On the `<table>`. The grid can write a width for the columns inline, so the
		// limits, not the width, give the table the width of its container.
		table: [
			'block min-w-full max-w-full',
			'sm:table sm:min-w-0 sm:max-w-none',
			// The hit area of a control at the edge of a row can go past the row. The clip
			// hides that part, so the scroll container gets no sideways scroll.
			'overflow-x-clip sm:overflow-x-visible',
			'[&>thead]:hidden sm:[&>thead]:table-header-group',
			'[&>colgroup]:hidden sm:[&>colgroup]:table-column-group',
			'[&>tbody]:block sm:[&>tbody]:table-row-group',
			// Each row, the spacers of a window and the empty state included. A cell
			// that spans the columns fills its row.
			'[&>tbody>tr]:[display:var(--phone-row,flex)] sm:[&>tbody>tr]:table-row',
			'[&>tbody>tr>[colspan]]:min-w-0 [&>tbody>tr>[colspan]]:flex-1',
		],
		// The cell rules of an `outline` table do not show. The rule of the row does.
		outline: '[--table-rule:0px] sm:[--table-rule:1px]',
		// A data row: the title line, then the values on the lines below it. The
		// `::before` takes a full line between the two, which breaks the line. The row
		// paints the wash of its stripe and its hover, because the space between two
		// cells holds no cell.
		row: [
			'flex-wrap',
			"before:order-2 before:basis-full before:content-[''] sm:before:content-none",
			'border-b last:border-b-0 sm:border-b-0',
			// The last row of a section (see `row.section`) ends without a rule.
			'[&:has(+[data-grid-section])]:border-b-0',
			...border.color.subtle,
			'bg-[image:linear-gradient(var(--row-wash),var(--row-wash))] sm:bg-none',
		],
		// On a data row with a last line, which starts after a break of its own.
		last: "after:order-4 after:basis-full after:content-[''] sm:after:content-none",
		// A row with a picture before its lines (`phoneLead`). The row is a grid,
		// not a flex box. The controls then sit on the center of all the lines, and each
		// line keeps their width free. Its columns are two for the grip and the checkbox,
		// one for the picture, one for the lines, and one for the actions. The picture is
		// out of the flow, so its height does not part the lines.
		lead: {
			row: [
				'[--phone-row:grid] grid-cols-[auto_auto_var(--phone-lead)_minmax(0,1fr)_auto]',
				'before:content-none after:content-none',
				'relative content-center sm:static sm:min-h-0',
			],
			// The size of the picture (`phoneLeadSize`): its box, and the room of the row for
			// it. Its column is the width of the picture and 4px, to which the cell of
			// the title adds its own padding. The least height keeps 8px above and below
			// the picture in a row of one line.
			size: {
				sm: { row: 'min-h-14 [--phone-lead:--spacing(11)]', box: 'size-10' },
				md: { row: 'min-h-19 [--phone-lead:--spacing(16)]', box: 'size-15' },
				lg: { row: 'min-h-24 [--phone-lead:--spacing(21)]', box: 'size-20' },
			},
			// The place of a cell in the grid. A control spans more rows than a row has
			// lines, and a row with no cell has no height.
			place: {
				title: 'col-start-4 row-start-1',
				value: 'col-start-4',
				last: 'col-start-4',
				// The margin makes the space between a control and the picture that between the
				// picture and the title. A row with two controls has it after each one.
				start: 'row-[1/span_20] me-1',
				end: 'col-start-5 row-[1/span_20]',
				hidden: '',
			},
			// The wash is on the row, as for the other cells (see `cell.base`).
			cell: 'absolute inset-y-0 start-0 col-start-3 flex items-center p-0 [--row-wash:initial] sm:hidden',
			box: 'flex items-center justify-center',
			// The subtitle of a section starts at the edge of the pictures.
			section: dan.space.cell.phone.start,
		},
		// The subtitle of the first section has less space above it, because no row comes before it.
		section:
			'[tr:first-child>&]:pt-[calc(var(--grid-row-padding)/2)] sm:[tr:first-child>&]:pt-(--grid-row-padding)',
		// The classes that take the place of a class of the cell itself. They go before
		// the `className` of the column, which thus wins over them. Each reads one
		// property that changes at `sm`, so the column drops the two values with it.
		own: {
			// The ink of a value: muted, then the ink of a cell.
			value: [
				'[--phone-ink:var(--color-zinc-600)] sm:[--phone-ink:var(--color-zinc-950)]',
				'dark:[--phone-ink:var(--color-zinc-400)] dark:sm:[--phone-ink:var(--color-white)]',
				...mode('text-(color:--phone-ink)', 'dark:text-(color:--phone-ink)'),
			],
			// The width of a control column: its content, then the least width.
			control: '[--phone-width:auto] sm:[--phone-width:1px] w-(--phone-width)',
		},
		// The classes that go last. The type, the least and the most width, and the
		// display take no specificity (`:where`), so the `className` of a column wins
		// over them at each width.
		cell: {
			// The wash is on the row (see `row`), and the width rules of the columns do
			// not apply (see `fit.scope`).
			base: [
				'[--row-wash:initial] sm:[--row-wash:inherit]',
				'[--grid-unfit:none] sm:[--grid-unfit:inherit]',
				'[--grid-held:none] sm:[--grid-held:inherit]',
			],
			title: [
				'order-1 flex-1 [:where(&)]:min-w-0',
				'[:where(&)]:font-medium sm:[:where(&)]:[font-weight:inherit]',
			],
			value: ['order-3', ...phoneValue],
			last: ['order-5', ...phoneValue],
			// A checkbox is lower than the title, so the cell centers it on that line.
			start: 'order-0 flex items-center sm:table-cell',
			// The control is on the center of the title line. It is higher than the
			// title, so the negative margins let its padding reach out of the line, and
			// it does not add space above the values.
			// The box of the actions is a flex box, because an icon button sits on the
			// baseline of a line, which is not its center.
			// The cell has no end padding, so the icon of a `flush` button ends at the
			// edge of the row.
			end: [
				dan.space.cell.phone.end,
				'order-1 self-center -my-(--grid-row-padding)',
				'[&>[data-grid-fit]]:flex sm:[&>[data-grid-fit]]:block [&>[data-grid-fit]]:items-center',
			],
			hidden: '[:where(&)]:hidden sm:[:where(&)]:table-cell',
			// A cell of a loading row has no content to give it a width, so the values
			// share their line. In a grid (see `lead`), each one fills its line.
			loading: 'flex-1',
			// A pinned cell does not stick here, so it needs no fill to cover the cells
			// under it (see `hostSurface`). The containment keeps the cell the
			// containing block of its layers, and the clip hides its edge shadow.
			pinned: [
				'[--surface-fill:transparent] sm:[--surface-fill:inherit]',
				'static [clip-path:inset(0)] [contain:layout] after:hidden',
				'sm:sticky sm:[clip-path:none] sm:after:block',
			],
		},
		toolbar: {
			// The sort and filter menus, in one row with the field before them. From
			// `sm`, the two boxes lay out nothing.
			row: [flex.row, 'items-center', dan.gap.scale.lg, 'sm:contents'],
			lead: 'min-w-0 flex-1 sm:contents',
			menu: [flex.row, 'shrink-0 items-center', dan.gap.scale.lg, dan.gap.touch.flush, 'sm:hidden'],
			// A toolbar, or its top row, that holds only the menus.
			only: 'sm:hidden',
			// A control that a menu of the phone layout holds there.
			wide: 'hidden sm:inline-flex',
		},
	},
	// Group-by icon button in a column header (see `GridGroupByButton`): press to
	// group the rows by the column, press again to ungroup.
	group: headerButton,
	cell: {
		// Utility columns sized to their content: the selection checkbox, the
		// row-actions cluster, and the master-detail expander. `w-px` shrinks each
		// to its content against the auto-width data columns. The selection cell
		// is also the containing block and the hover group of the hit area of its
		// checkbox. That hit area fills the cell, so the cell sets the touch gaps to
		// zero, and the hit area of the checkbox (`TouchTarget`) keeps to the box. A
		// floor on the box would go into the next row.
		select: [fitCell, 'relative group/field', touch.flush.x, touch.flush.y].join(' '),
		actions: 'w-px whitespace-nowrap',
		// The hit area of the selection checkbox (see `GridSelectCheckbox`): a label
		// of the checkbox that fills the cell. The hover of the label shows on the
		// box, as the hover of the label of a checkbox field does. Cells do not
		// overlap, so the hit areas of two checkboxes do not overlap, and a hit
		// area does not go into a header or a data cell.
		hit: ['absolute inset-0', ...cursor, 'touch-manipulation'],
		expander: fitCell,
		// The box around the content of a utility cell. It is `max-content` wide at any
		// column width, so the autosizer reads the content width from it and sizes the
		// column to that. `centered` holds the content in the middle of a wider column,
		// as `text-center` does for the selection, expander, and grip cells.
		fit: {
			base: ['block', 'w-max'],
			centered: ['block', 'w-max', 'mx-auto'],
		},
		// One-line cell content that truncates to an ellipsis at the column width.
		// `block` gives the span the cell's width so the fixed/auto column bounds it.
		truncate: ['block', 'truncate'],
		// The same span while it holds an open editor. A span that clips is a
		// scroll container. The validation message shows below the cell, and its
		// scroll into view then scrolls the span and clips the editor. This form
		// lets the content overflow and keeps the one line.
		editing: ['block', 'whitespace-nowrap'],
		// The search-highlight wash behind a matched substring when `search.mode`
		// is `'highlight'` (mark, don't prune). The wash is `iro.match`, the wash of
		// the JsonTree search match too, so a match reads the same across the system.
		// Forced colors remove it, so the match paints the `Mark` pair. `text-inherit` drops the browser's default
		// yellow/black <mark> ink, and the wash carries no box metrics, so the marked
		// run's width matches the plain text and the column autosizer still measures
		// the intrinsic content width.
		mark: [...iro.match, rounded.sm, 'text-inherit', forced.highlight],
		// Truncation tooltip surface: cap the width and let long text wrap inside.
		tooltip: ['max-w-xs', 'whitespace-normal', 'wrap-break-word'],
	},
	head: {
		// One-line header title that truncates to an ellipsis when it outgrows the
		// column. `min-w-0` overrides the flex item's `min-width: auto` so it shrinks
		// within the header's flex slot (and, for a sortable column, within the sort
		// button) instead of pushing past the cell into its neighbor.
		title: ['block', 'truncate', 'min-w-0'],
		// The title with the `prefix` and the `suffix` of the column. `min-w-0`
		// keeps the title shrinkable, so that it still truncates beside them.
		titleGroup: [flex.inline, 'min-w-0', dan.gap.scale.xs, ...headerRow],
		// A column header cell, 44 px high on a coarse pointer.
		cell: coarseRow,
		// A frozen column's header affordances: the title, then the pin button.
		pinned: {
			// The group of the title and the pin button of a pinned column. `min-w-0`
			// keeps the title shrinkable, so it still truncates beside the button.
			// The `xs` gap sets the space between the title and the button, and
			// `headerRow` sets it on a coarse pointer.
			label: [flex.inline, 'min-w-0', dan.gap.scale.xs, ...headerRow],
			// The pin button on the header of a frozen column: an icon-only control
			// that unpins the column. It is muted at rest, and it tints on hover and
			// focus. The button comes after the title, so the title aligns with the
			// values of its cells. Thus the button is not at the cell edge, where a
			// control of the next cell, or a control that scrolls under a pinned
			// edge, is near. The button holds a `TouchTarget`, so its hit area takes
			// the floor of the pointer, and `headerRow` caps it. The focus ring is
			// `inset`, as on the grip.
			button: [
				flex.inline,
				'shrink-0',
				'relative',
				text.muted,
				fg.hover,
				focus.inset,
				cursor,
				'select-none',
			],
		},
	},
	sort: {
		// `min-w-0` lets the button shrink within the header slot so its title can
		// truncate; the title carries the ellipsis while the sort arrow holds its size.
		// The trailing pair holds the title at the muted shade on hover while a column
		// drag lifts and mutes this header (an ancestor carrying `data-[dragging]`);
		// otherwise `fg.hover` would brighten the held column's own title under the
		// dragging pointer, fighting the dim cue. The `hover:not-disabled:not-data-disabled` modifiers
		// mirror `fg.hover`, and the `[data-dragging]` ancestor adds the specificity
		// that outranks it, so the hold lands without `!`. Inert on any header with no
		// dragging ancestor: every non-reorder header, and a reorder header at rest.
		button: [
			flex.inline,
			'relative',
			'min-w-0',
			text.muted,
			fg.hover,
			focus.ring,
			cursor,
			'select-none',
			'[[data-dragging]_&]:hover:not-disabled:not-data-disabled:text-zinc-500',
			'dark:[[data-dragging]_&]:hover:not-disabled:not-data-disabled:text-zinc-400',
		],
		// The sort arrow. It keeps its size while the title beside it truncates.
		icon: {
			base: [text.default, 'shrink-0'],
			// The arrow of a column that is not sorted. It is hidden, but it keeps its
			// box. Thus the header floor of a sortable column holds the title and the
			// arrow, and a sort does not truncate the title.
			idle: 'invisible',
		},
		// Priority number beside the arrow under a multi-column sort: small, muted,
		// and tabular, so digits hold their box.
		// The digit is the `::after` content, from `data-priority`. The name of the
		// sort button gives the priority. A text node would put the digit in the
		// visible text of the button, which then does not match its name for axe
		// (`label-content-name-mismatch`, WCAG 2.5.3).
		//
		// The digit takes no width, so it does not cut the title of a narrow column.
		// It sits beside the shaft of the arrow, away from the head: low on an up
		// arrow and high on a down arrow. Thus it stays clear of the next button.
		badge: [
			'absolute',
			'start-full',
			'-ms-1',
			'in-aria-[sort=ascending]:translate-y-1',
			'in-aria-[sort=descending]:-translate-y-1',
			size.xs,
			'leading-none',
			'tabular-nums',
			text.muted,
			'after:content-[attr(data-priority)]',
		],
	},
	reorder: {
		// Lift the actively dragged column above its neighbors and float it on its
		// own opaque surface so the columns it slides over stay hidden. Without the
		// fill, a transparent cell let their text bleed through, and the former
		// `opacity-70` softening could only dim that bleed, never stop it. The
		// z-index only bites where the cell is a positioned box (sticky headers
		// already are; `shift` promotes the rest for the duration of the drag) and
		// the shadow reads the lifted column as picked up off the table.
		cell: {
			base: [
				'data-dragging:z-20',
				'data-dragging:shadow-lg',
				// The held column dims its text to the muted foreground (header and body
				// alike, since this class is shared), so the dragged column reads as
				// lifted/in transit and a keyboard lift with Space, which moves nothing
				// until an arrow key, isn't left without a cue. Mirrors `iro.text.muted`;
				// the header already sits at this shade (table `header` base), so the
				// visible shift is the bright body (`text.default`) dimming to meet it.
				// `data-[dragging]` out-specifies the cell's resting color, so the
				// override lands without `!`.
				'data-dragging:text-zinc-500',
				'dark:data-dragging:text-zinc-400',
				...draggingSurface,
				...forced.lift.inset.dragging,
			],
			// Promotes a non-sticky reorder cell to `relative` while dragging so its
			// lift z-index takes effect.
			shift: 'data-dragging:relative',
			// Whole-header drag handle (`reorder.handle: false`): the header cell
			// itself carries the grab cursor, and suppresses text selection and
			// touch-scroll so a press anywhere on the header lifts the column. The
			// cursor turns to grabbing while lifted (`data-[dragging]`, the same
			// live-drag flag the grip uses, not `:active`, so a context-menu press
			// doesn't strand it). A sortable column's sort control keeps
			// `cursor-pointer`: set on the control itself, it out-resolves this
			// inherited grab cursor on that child.
			grab: grab.default,
		},
		// Keeps the grip, title, and any sort control on one baseline. A block-level
		// flex (not inline) fills the header width so the title between the grip and
		// the filter button can shrink to an ellipsis instead of overrunning the cell.
		// On a fine pointer, the gap caps the hit areas of the header buttons, as in
		// `filter.slot`. On a coarse pointer, `headerRow` sets the gap and the cap.
		layout: [flex.row, 'min-w-0', dan.gap.scale.xs, dan.gap.touch.x.xs, ...headerRow],
		// The grabbing cursor follows the live drag (`data-[dragging]`), not the
		// pointer's `:active` state: a right-click presses the grip `<button>` into
		// `:active` too, and the context menu swallowing the matching pointerup
		// would leave that cursor stuck as if the column were still held.
		// `-ms-1.5` pulls the grip toward the inline start by the GripVertical glyph's
		// optical inset (its dots sit a third of the way into the `size-5` box), so the
		// visible grip lines up over the column's cell values instead of floating a step
		// past their start.
		// That pull seats the box flush to the table's horizontal scroll wrapper
		// (`overflow-x-auto`), so its focus ring is `inset` (clip-safe, like
		// `k.nav.cell` and the `k.resize.grip` color shift) rather than the outset
		// `ring` the wrapper would shave at the edge.
		handle: [...grip, '-ms-1.5'],
	},
	row: {
		// A clickable row (`onRowClick`): the pointer cursor. The keyboard reaches
		// the row through the cursor, whose cell ring is `k.nav.cell`. Its hover
		// wash is the shared `<Table hover>` variant `GridData` enables for a row
		// click. Interactive cell content (buttons, the select checkbox) handles its
		// own clicks; the row guard skips those.
		clickable: 'cursor-pointer',
		// A row that `isRowLoading` marks, while it waits on data (`hannou.busy`).
		loading: busy,
		section: {
			// The subtitle of a section. Its block padding is that of a cell at both
			// edges, so the space above it and below it is the same. It takes no
			// press, so it takes no wash under the pointer. Its digits align with no
			// column, so it does not take the tabular figures of the table.
			cell: [
				text.muted,
				'font-medium normal-nums',
				'py-(--grid-row-padding)',
				'[--row-wash:initial]',
			],
		},
		group: {
			// A 2px rail down the group's leading edge, keyed by color, so a cell reads
			// `rail[group.color ?? 'neutral']` (see {@link railLayer}). The first cell
			// of each row in the group carries it: the header, each leaf, the total, and
			// the loading rows. Thus it shows as one bar, the row analog of the
			// underline rule of a column group. In an outlined grid, the row rules cross
			// the translucent neutral rail. Each entry is complete, so a cell
			// takes one entry and no merge order applies.
			rail: { ...railColor, neutral: railNeutral },
			// The label cell of a group header, 44 px high on a coarse pointer.
			cell: coarseRow,
			// Chevron at the row's trailing edge: the group row renders a right chevron
			// when collapsed and a down chevron when expanded; `shrink-0` holds its size
			// beside the label. A right-to-left grid mirrors it, so a collapsed chevron
			// points to the inline end. The mirror leaves the down chevron as it is.
			chevron: ['shrink-0', 'rtl:-scale-x-100'],
			// The reveal wrapper inside each leaf and group total cell. Its clip is `overflow-clip`, which
			// does not scroll, so the content widens its column as on a flat row. Else a
			// fit column with an empty header, such as the expander, shrinks to its
			// padding. A detail panel keeps `overflow-hidden`, so wide content in it
			// does not widen the grid.
			reveal: {
				...reveal,
				clip: ['overflow-clip', 'min-h-0'],
				// The cell padding on the reveal wrapper, in the stepped classes of the
				// kata/table cell padding, so an animated leaf cell matches an ordinary one,
				// and collapses that padding to nothing at height 0.
				pad: `${dan.space.cell.x} ${dan.space.cell.y}`,
			},
		},
		reorder: {
			// The row drag-handle cell: a narrow, centered column holding the grip,
			// sized to content like the selection cell.
			cell: fitCell,
			// Grip button carrying the row's drag activator: the grip of the column
			// reorder handle (`k.reorder.handle`), with no optical pull. `touch-none`
			// keeps a touch-drag from scrolling the page instead of lifting the row.
			handle: {
				base: grip,
				// The grip while reordering is unavailable (a column sort orders the
				// rows, or the `rowReorder` prop sets `disabled`). It shows for layout
				// stability but is inert and dimmed, so it reads as "not draggable now"
				// rather than missing. It is a native disabled `<button>`, so the dim and
				// the cursor of `hannou` apply. It takes no drag rules: a touch on it can
				// still scroll the page.
				disabled: [flex.inline, 'shrink-0', text.muted, ...disabled.base, ...cursor],
			},
			// Lifts the actively dragged row above its siblings on an opaque surface
			// with a shadow, so the rows it slides over stay hidden behind it: a
			// transparent `<tr>` would let their content bleed through. Gated on the
			// `data-[dragging]` the row carries; the fill matches the surface under the
			// grid (see `hostSurface`/`draggingSurface`).
			dragging: [
				'data-dragging:relative',
				'data-dragging:z-10',
				'data-dragging:shadow-lg',
				...draggingSurface,
				...forced.lift.inset.dragging,
			],
		},
		// The new-row slot of an editable grid. Its cells stick to the top or the
		// bottom edge of the scroll container, over the data rows (`z-[1]` for a
		// pinned cell) and under the sticky header (`z-10`). A pinned cell of the
		// slot rides one layer higher, so a scrolled cell of the slot slides under
		// it. The top offset is the height of a sticky header, which the slot
		// measures into `--grid-new-row-top`.
		new: {
			cell: {
				base: ['sticky z-[2]', hostSurface],
				pinned: 'z-[3]',
				top: 'top-(--grid-new-row-top)',
				bottom: 'bottom-0',
				// The cell of the Add column. It also sticks to the inline end, over a
				// scrolled cell of the slot, like a pinned cell. The column is empty in the
				// other rows, so only this cell sticks there.
				add: 'end-0 z-[3] w-px whitespace-nowrap',
			},
			// The box around the control of the Add cell. It is as wide as the
			// control at any width of the cell, so the cell can measure it.
			control: 'inline-flex w-max align-middle',
		},
	},
	aggregate: {
		// Aggregated figures on group-header and total rows: firmer than the data
		// they summarize, tabular so they align down their columns.
		cell: ['tabular-nums', 'font-medium'],
		// The total row's leading "Total" label, matching the figures' weight. The
		// grand total label is a row header, so the label sets the cell text color
		// over the muted color of a header.
		label: [text.default, 'font-medium'],
		// The figure of the first column, after the label that takes its cell.
		lead: [text.default, 'ms-1'],
	},
	detail: {
		// The master-detail chevron in an expander cell (`hannou.turn`). The class
		// rides the chevron `<svg>` directly (the expander passes `data-open` and
		// this recipe onto the lucide element), which rotates about its own center
		// without a wrapper.
		chevron: ['shrink-0', ...turn],
		// The reveal wrapper in the `<td>` of the detail row, as the group leaves
		// have, so a panel grows and shrinks to its content height.
		reveal: { ...reveal },
		// The panel's own inset, set off from the rows with a hairline top rule and
		// a faint recessed surface so it reads as a nested region, not another row.
		panel: [
			dan.space.scale.p.md,
			'border-t-2',
			...mode(
				['border-zinc-950/5 bg-zinc-50', 'contrast-more:border-zinc-950/50'],
				['dark:border-white/10 dark:bg-white/[0.02]', 'dark:contrast-more:border-white/50'],
			),
		],
	},
	resize: {
		// Fixed layout + a <colgroup> of exact widths so resizing one column
		// changes only that column (and the table's total width) instead of
		// redistributing across siblings; the table scrolls horizontally past its
		// container in the Table's own overflow wrapper.
		fixed: 'table-fixed',
		// The `<colgroup>` of a resizable grid. Chromium can select a `<col>` as
		// the scroll anchor, and a `<col>` does not move when a row above the
		// viewport opens or closes. So the anchor skips the `<colgroup>`, and it
		// selects a body row, as it does in a grid that is not resizable.
		colgroup: '[overflow-anchor:none]',
		// Anchors the absolutely-positioned resize handle on a non-sticky header (a
		// sticky header already positions itself; a reordering header's shift
		// transform also forms a containing block, but `relative` keeps the anchor
		// explicit and shared by both). The handle lives in the header, so there is
		// no body-region overflow to lift over the column's cells.
		cell: 'relative',
		// The trailing padding of each resizable header, on the `<table>` element.
		metrics: resizeMetrics,
		// Resize grab zone on a resizable header's trailing edge, anchored to the
		// inside of that edge (`end-0`, no outward shift) and widening into the cell.
		// The edge is logical, so a right-to-left header holds it on the left. Its
		// width is twice the horizontal cell padding at each step, the ramp of
		// `metrics`. It spans the header cell's height (`h-full`): the
		// affordance lives in the header, not down the column. `justify-center` lands
		// the grip one cell-padding in from the trailing edge (flush with where a
		// truncating header's label and body values clip) and `items-center` centers
		// the short grip vertically. The grab zone does not overhang the
		// boundary: an outward overhang gets painted over by a neighbor's opaque
		// sticky/pinned header, and on the trailing column inflates the horizontal scroll.
		handle: [
			'absolute top-0 end-0 z-10 h-full',
			dan.size.resize.handle,
			flex.row,
			'justify-center',
			'cursor-col-resize select-none outline-none',
			// The handle drags along the x axis, so it keeps the vertical pan.
			...hannou.drag.horizontal,
		],
		// Grip line, which the handle draws as its `::after`: a short 2px rounded
		// bar (`h-4`) in the resize grip ink (`sen.grip`) of the `ResizableHandle`
		// grip, so every resize affordance reads the same. It is centered in the grab
		// zone (`justify-center` on the handle) one cell-padding in from the trailing
		// edge. Always visible: muted at rest, tinting on hover, turning accent on
		// keyboard focus or active drag. Focus shows as a color change, not an outset
		// ring, so the scroll container can't clip it.
		grip: [
			'after:h-4 after:w-0.5',
			'after:transition-colors',
			...sen.grip,
			// The dark hover color of `sen.grip` sorts after `data-resizing:` at the same
			// specificity, so the drag color repeats in dark.
			...mode('data-resizing:after:bg-focus-600', 'dark:data-resizing:after:bg-focus-500'),
			'data-resizing:focus-hue',
			// The drag color outranks the shape too, so the shape repeats under it.
			'forced-colors:data-resizing:after:bg-[CanvasText]',
		],
	},
	// The automatic layout: the browser's automatic table layout, while the
	// `<table>` carries `data-grid-fit-layout`. The browser sizes each column from
	// its content. A grid whose widths the browser owns renders this layout, on the
	// server too (see `createColumnSizer`). The cell rules act only in this layout,
	// so the fixed layout of a sized grid keeps its widths.
	//
	// Each cell rule reads the `<table>` of its own grid, so a grid in a detail panel
	// does not take the rules of the outer grid. A rule of the header cell itself
	// selects its table by the path from the `<table>` to the cell, and it outranks
	// the `headerClassName` of the column. Each other rule reads the variables
	// that `scope` writes on the `<table>` of each grid.
	fit: {
		// On the `<table>`. `fill` keeps the `w-full` of the table, so the browser
		// gives the spare width to the columns. `content` takes the width of the
		// content.
		table: ['data-grid-fit-layout:table-auto', 'data-[grid-fit-layout=content]:w-max'],
		// On a data header: the floor of the column (`--grid-min`). That is its
		// `minWidth`, or its least width when that is more (see `fitHeaderProps`),
		// else the default that the `<table>` writes (`FIT_TABLE_STYLE`).
		floor: '[[data-grid-fit-layout]>*>tr>&]:min-w-(--grid-min)',
		// On a data header: a column that takes no spare width. That is a frozen
		// column, or a column with a `maxWidth`.
		tight: '[[data-grid-fit-layout]>*>tr>&]:w-px',
		// On a data header with a `maxWidth`: the title and its controls ask for the
		// `maxWidth` at most (`--grid-cap`). While the grid holds the least widths,
		// they ask for none: the least width of the column includes them, inside the
		// `maxWidth` with the padding of the cell. The row still fills a wider cell, so
		// the filter button stays at its end.
		capped: [
			'**:data-grid-header:max-w-[var(--grid-unfit,var(--grid-cap))]',
			'**:data-grid-header:min-w-[var(--grid-unfit,100%)]',
			'**:data-grid-header:[contain:var(--grid-held)]',
		],
		// A column that keeps its width (a `width` seed): its `<col>` holds the
		// width, and its content does not widen it.
		kept: {
			head: '**:data-grid-header:[contain:var(--grid-unfit,inline-size)]',
			cell: [
				'**:data-grid-content:[contain:var(--grid-unfit,inline-size)]',
				'**:data-[slot=grid-edit-slot]:[contain:var(--grid-unfit,inline-size)]',
			],
		},
		// On the content span of a body cell: the content asks for the `maxWidth`
		// of its column at most (`--grid-cap`, see `fitCellProps`), else for the
		// default that the `<table>` writes (`FIT_TABLE_STYLE`). The span still
		// fills a wider column.
		cap: ['max-w-[var(--grid-unfit,var(--grid-cap))]', 'min-w-[var(--grid-unfit,100%)]'],
		// On the `<table>` of each grid, with the automatic layout or not, so that
		// no cell inherits a value of an outer grid:
		//
		// - `--grid-unfit` is unset in the automatic layout, so a rule takes its
		//   fallback, the value for that layout. Else it is `none`. That is a value of
		//   `max-width` and `contain`. It is not valid for a `min-width`, which then
		//   takes `auto`.
		// - `--grid-held` is the containment of the content while the `<table>`
		//   carries `data-grid-fit-held`, else none.
		// - `--grid-slot-min` is the least width of the slot of an open editor
		//   (`k.edit.slot`).
		scope: [
			'[--grid-unfit:none]',
			'data-grid-fit-layout:[--grid-unfit:initial]',
			'[--grid-held:none]',
			'data-grid-fit-held:[--grid-held:inline-size]',
			'[--grid-slot-min:0px]',
			'data-grid-fit-layout:[--grid-slot-min:max-content]',
		],
		// On the content span of a body cell, while the `<table>` carries
		// `data-grid-fit-held`: the content does not widen its column. The least
		// width of the header holds the content that the grid measured, so a later
		// row truncates until the next pass reads it.
		held: '[contain:var(--grid-held)]',
		// On the control box of the Add cell while an add is in flight: the wider
		// pending label does not widen the column, which keeps its measured width.
		pending: '[contain:var(--grid-unfit,inline-size)]',
	},
	filter: {
		// Header row: title on the left, filter button across from it on the right.
		// In a narrow column the group-by and filter buttons close to the gap, so
		// on a fine pointer the gap also caps their hit areas (`TouchTarget`). On a
		// coarse pointer, `headerRow` sets the gap and the cap.
		slot: [flex.row, 'justify-between', dan.gap.scale.xs, dan.gap.touch.x.xs, ...headerRow],
		// The filter icon button in a column header.
		button: headerButton,
	},
	// The error of a load that failed, with its Retry button before the message,
	// as in a failed chat reply. A long message wraps beside the button.
	loadError: [flex.row, dan.gap.scale.sm],
	footer: {
		// Footer below the table. The footer is its own size container, so the
		// layout follows the width that the grid has (a dashboard tile, a
		// dialog, a page), not the viewport.
		base: ['@container', 'pt-2'],
		// One row of three equal `flex-1` tracks: the page-size picker at the
		// start, the navigation centered, and the row-range status at the end. A
		// footer too narrow for the three tracks wraps a track to the next line,
		// so the status stays in the grid (WCAG 1.4.10).
		bar: [flex.row, 'flex-wrap', dan.gap.scale.md],
		// Each `bare` form is a footer with no page-size picker, below `@2xl`: the
		// empty start track goes, so Previous/Next sit at the start and the status
		// at the end. From `@2xl` the numbered pages stay centered.
		controls: {
			// Page-size picker: the start track. It renders even when it is empty,
			// so the navigation stays centered.
			base: [flex.inline, 'flex-1', dan.gap.scale.lg],
			bare: ['hidden', '@2xl:flex'],
		},
		nav: {
			// Page navigation: the centered middle track.
			base: ['flex', 'flex-1', 'justify-center'],
			bare: ['justify-start', '@2xl:justify-center'],
		},
		// The `<Pagination>` in the track. The footer has its own narrow layout
		// (`pages`), so the pagination is not a size container here, and the
		// page list of `<Pagination>` keeps its wide window. It also takes the
		// width of its content again, so the track centers it.
		pagination: ['w-auto', '@container-normal'],
		// Numbered pages: only from `@2xl`. Below it, Previous/Next carry the
		// navigation and the status names the position.
		pages: ['hidden', '@2xl:flex'],
		// Row-range status ("1–10 of 47"): the end track, aligned to the inline
		// end.
		status: [size.md, text.muted, 'flex-1', 'whitespace-nowrap', 'text-end', 'tabular-nums'],
	},
	// Condensed down-projections layered on the compact density the grid forwards
	// to `<Table>` when `condensed` is set. All cast from the `<table>` element
	// onto its descendants (like the table's own outline projections) so
	// cells and headers read no context and the family still renders in RSC. They
	// reach only what lives in the table's own DOM: a portaled overlay (context
	// menu, column-manager dialog) is out of scope and keeps the step around the grid,
	// since `condensed` is a table-density preset, not a theme its overlays adopt.
	condensed: {
		// Step header + body cell text below the table's `text-base` base. The
		// selector targets the cell element, so a consumer cell that sets its own
		// size still overrides it.
		// An icon or a badge in a cell takes the `sm` step of the table scope, and
		// one with an explicit `size` keeps that size.
		font: ['[&>*>tr>:is(td,th)]:text-sm'],
	},
	// The opt-in summary footer (`GridFooterOptions`) below the table: a small, muted
	// status bar. Wraps on narrow viewports; the leading slot holds a single count
	// (the selected total swaps in over the row total in place), and any custom
	// content is pushed to the far edge by `ms-auto` in the trailing cluster.
	summary: {
		bar: [flex.row, 'flex-wrap', dan.gap.x.lg, dan.gap.y.xs, size.md, text.muted],
		// `min-w-0` so the cluster can shrink past its content: a flex item's automatic
		// minimum is its content width, which pinned this slot to the intrinsic width of
		// whatever the consumer rendered, overflowing the bar instead of clipping inside it.
		trailing: [flex.row, 'flex-wrap', dan.gap.x.lg, dan.gap.y.xs, 'ms-auto', 'min-w-0'],
		item: 'whitespace-nowrap',
	},
	// Data-body state washes projected from the `<table>` onto its data `<tbody>`
	// by its slot, so the header, the filter row, the new-row slot, and the totals
	// stay crisp. Currently the server-sort settle: a manual sort emits
	// its change to the consumer, who fetches the reordered rows; until they land
	// the grid dims the current rows rather than swapping in a skeleton, so the data
	// stays readable while it reorders.
	body: {
		// While a server-side (manual) sort is in flight, the whole data body
		// signals busy until the reordered rows arrive. The signal is a
		// `motion-safe` pulse, or, for a reduced-motion user, a static 50% dim in
		// its place (never both: the pulse already troughs to that opacity, so the
		// standing dim is the reduced-motion fallback alone).
		settling: [
			'[&>tbody[data-slot=table-body]]:motion-safe:animate-pulse',
			'[&>tbody[data-slot=table-body]]:motion-reduce:opacity-50',
		],
	},
	// The "Exporting" overlay: a scrim over the whole grid while an async export
	// resolves its rows, with a centered label.
	//
	// It covers the grid wrapper rather than the table alone, so the search,
	// filters, and sort that decide *what* is being exported can't be changed out
	// from under a file mid-write. `k.wrapper.base` already carries `relative isolate`,
	// so the scrim needs no positioning host of its own and its z-index is scoped
	// to the grid's own stacking context: above the frozen header's `z-20`, and
	// still under page chrome outside the grid.
	exporting: {
		scrim: ['absolute inset-0 z-30', flex.row, 'justify-center', ...backdrop.base],
		// Reads as lifted off the scrim: the same fill + ring + shadow a floating
		// panel takes, so the label belongs to the library's raised surfaces rather
		// than being a bare string over a blur.
		label: [
			// `flex.row` centers its items already; only the gap and box are ours.
			flex.row,
			dan.gap.scale.sm,
			'px-3 py-2',
			rounded.md,
			'shadow-md',
			...ring.default,
			...omote.bg.surface,
			size.sm,
			'font-medium',
		],
	},
	// Framer transition configs (spread/passed to an `m` element, never to
	// `cn`). Unlike the CSS `grid-template-rows` reveals the group and detail rows
	// use, a sort reflow moves whole rows between slots: a FLIP `layout` animation,
	// which only a real `m.tr` can drive.
	motion: {
		// Layout transition for the sort row reflow: on a sort, each stable-keyed
		// row FLIPs from its old place to its new one on the shared `layoutId`
		// spring. Reduced motion stands the whole animation down upstream, so no
		// `instant` branch is needed here.
		sort: { layout: spring.slide },
		// The make-room glide of an in-flight column drag. Applied imperatively
		// (`animate()` onto the shift CSS variable in `grid-reorder.ts`), never
		// spread onto a motion element.
		shift: spring.snap,
		// The shift under reduced motion: the columns make room at once.
		instant,
	},
	nav: {
		// The `<table>` of each grid can hold the focus. In a `navigable` grid, it is
		// the cursor's single tab stop. In each other grid, the focus keep of the
		// grid gives it the focus when a focused part leaves the DOM. While a cell
		// is active, the table shows no focus ring of its own, so the ring of the
		// active cell is the one indicator. Escape removes the cursor, and focus
		// that comes back from a portal seats none. The table then has no
		// `aria-activedescendant` and takes the inset ring, so the focus stays
		// visible (WCAG 2.4.7). Forced colors remove the ring, so an inset outline
		// shows the focus there.
		table: [
			'outline-0 ring-inset',
			'[&:not([aria-activedescendant])]:focus-visible:ring-2',
			...mode(
				'[&:not([aria-activedescendant])]:focus-visible:ring-focus-600',
				'dark:[&:not([aria-activedescendant])]:focus-visible:ring-focus-500',
			),
			'[&:not([aria-activedescendant])]:focus-visible:focus-hue',
			'forced-colors:[&:not([aria-activedescendant])]:focus-visible:outline-solid',
			'forced-colors:[&:not([aria-activedescendant])]:focus-visible:outline-2',
			'forced-colors:[&:not([aria-activedescendant])]:focus-visible:-outline-offset-2',
			'forced-colors:[&:not([aria-activedescendant])]:focus-visible:outline-[Highlight]',
		],
		// Active-cell cursor ring for a `navigable` read-only grid, driven by the
		// `data-shown` the cell marker toggles onto the owning cell of the cursor.
		// The cell carries it while the cursor shows its ring: after a key, and
		// not after a press, as `:focus-visible` does. A press seats the cursor
		// with no ring. Inset so the scroll container can't clip it. It takes the color of
		// `focus.ring` (focus-600 on light, focus-500 on dark), so the active cell and the
		// focus ring of a header or a control read as one indicator. While a
		// control in the cell shows its own focus ring (`:focus-visible`), that
		// ring marks the place, so the cell shows none: one ring at a time. A
		// mouse press that focuses a control, such as a button, shows no ring on
		// the control or on the cell, until a key. An open editor draws no ring of
		// its own, and the cell rings it instead (`k.edit.cell`).
		cell: [
			'data-shown:not-has-[:focus-visible]:ring-2',
			'data-shown:ring-inset',
			'data-shown:not-has-[:focus-visible]:ring-focus-600 dark:data-shown:not-has-[:focus-visible]:ring-focus-500',
			'data-shown:not-has-[:focus-visible]:focus-hue',
			// Forced colors remove the ring, which is a box-shadow. This inset outline
			// replaces it there, as in `focus.inset`.
			'forced-colors:data-shown:not-has-[:focus-visible]:outline-solid',
			'forced-colors:data-shown:not-has-[:focus-visible]:outline-2',
			'forced-colors:data-shown:-outline-offset-2 forced-colors:data-shown:outline-[Highlight]',
			// A cell of the cursor's range (`range`) takes a tint and a hairline
			// outline. The outline, not the tint, holds the 3:1 contrast of the state
			// (WCAG 1.4.11). It is an outline, so it does not stack with the ring.
			// The dark tint is half strength: on a full `blue-950`, the `blue-600`
			// ring and outline fall below 3:1.
			'data-in-range:outline-1',
			'data-in-range:-outline-offset-1',
			'data-in-range:outline-blue-600',
			...mode('data-in-range:bg-blue-50', 'dark:data-in-range:bg-blue-950/50'),
			// The tint replaces the fill of a frozen cell, which must stay opaque (see
			// `pinned.cell`). So a frozen cell mixes the dark tint with that fill, to the
			// color that the tint shows over it. The light tint is opaque with no mix.
			'dark:data-grid-pin:data-in-range:bg-[color-mix(in_srgb,var(--color-blue-950)_50%,var(--surface-fill,var(--color-zinc-950)))]',
		],
		// These keys style the fill handle overlay on the active cell.
		fill: {
			// The anchor of the overlay: a line of no height after the table, in its
			// scroll container. It holds the overlay, so the overlay scrolls with the
			// cells.
			anchor: 'relative h-0',
			// The box of the overlay, which the grid places on the active cell. It
			// lets the pointer through to the cell. A pinned cell sits over the
			// scrolled cells, and the box sits over the pinned cell.
			// The box moves by a physical `translate` from the left edge of the anchor.
			// biome-ignore lint/plugin/no-physical-side: `placeBox` measures from the left edge
			box: 'pointer-events-none absolute top-0 left-0 z-0 data-pinned:z-[1]',
			// The fill handle on the bottom end corner of the active cell (`range` in
			// a managed editable grid). A drag from it fills. The square sits inside
			// the corner, so the scroll region does not clip it at the last row or
			// column. The hit area grows 9px past the 6px padding box on each side,
			// to 24px (WCAG 2.5.8). The keys and the cell menu give the same fills
			// with no drag (WCAG 2.5.7).
			handle: [
				'pointer-events-auto absolute bottom-0 end-0 size-2 cursor-crosshair border',
				'before:absolute before:-inset-2.25',
				'bg-blue-600',
				...mode('border-white', 'dark:border-zinc-900'),
			],
		},
	},
	// Inline editing: an open cell renders its editor (the grid's own Input /
	// NumberInput / Listbox, or a column `editCell` slot) on the `bare` surface
	// of a Control, so the editor draws no chrome and takes the full content
	// width of the cell. The cell draws the frame and the focus ring instead.
	edit: {
		// The rings of an editable data cell while it holds an open editor
		// (`host`). The cursor's ring (`k.nav.cell`) marks the active cell. An open
		// cell that has neither the ring of the cursor nor focus takes a hairline, so the
		// cells of an open row read as fields. The cell with focus takes the ring
		// of the cursor. A refused value rings the cell red, focused or not. The
		// selectors exclude each other, so no ring stacks on another.
		cell: [
			'has-[[data-slot=grid-edit-host]]:ring-inset',
			'has-[[data-slot=grid-edit-host]:not([data-invalid])]:not-data-shown:not-has-[:focus-visible]:ring-1',
			...mode(
				'has-[[data-slot=grid-edit-host]:not([data-invalid])]:not-data-shown:not-has-[:focus-visible]:ring-zinc-500',
				'dark:has-[[data-slot=grid-edit-host]:not([data-invalid])]:not-data-shown:not-has-[:focus-visible]:ring-zinc-500',
			),
			'has-[[data-slot=grid-edit-host]:not([data-invalid])]:has-[:focus-visible]:ring-2',
			'has-[[data-slot=grid-edit-host]:not([data-invalid])]:has-[:focus-visible]:ring-focus-600',
			'dark:has-[[data-slot=grid-edit-host]:not([data-invalid])]:has-[:focus-visible]:ring-focus-500',
			'has-[[data-slot=grid-edit-host]:not([data-invalid])]:has-[:focus-visible]:focus-hue',
			'has-[[data-slot=grid-edit-host][data-invalid]]:ring-2',
			...mode(
				'has-[[data-slot=grid-edit-host][data-invalid]]:ring-red-600',
				'dark:has-[[data-slot=grid-edit-host][data-invalid]]:ring-red-500',
			),
			// Forced colors remove the rings, which are box-shadows. An inset
			// outline replaces each: 1px for an open cell, 2px in `Highlight` for
			// the cell with focus, and 2px for a refused value.
			'forced-colors:has-[[data-slot=grid-edit-host]]:outline-solid',
			'forced-colors:has-[[data-slot=grid-edit-host]]:outline-1',
			'forced-colors:has-[[data-slot=grid-edit-host]]:-outline-offset-1',
			'forced-colors:has-[[data-slot=grid-edit-host]]:has-[:focus-visible]:outline-2',
			'forced-colors:has-[[data-slot=grid-edit-host]]:has-[:focus-visible]:-outline-offset-2',
			'forced-colors:has-[[data-slot=grid-edit-host]]:has-[:focus-visible]:outline-[Highlight]',
			'forced-colors:has-[[data-slot=grid-edit-host][data-invalid]]:outline-2',
			'forced-colors:has-[[data-slot=grid-edit-host][data-invalid]]:-outline-offset-2',
		],
		// Host for a cell's editor. Its one grid area stacks the editor over the
		// display content (`rest`), so the cell keeps the height that it has at
		// rest. The least width of the track is the least width of the editor
		// (`slot`). The display content clips, so it adds no least width. The
		// host is the containing block of a grown editor (`grown`), so the scroll
		// area of the grid clips the editor and scrolls it with the cell.
		host: ['relative', 'grid grid-cols-[minmax(auto,1fr)]', 'w-full'],
		// The display content of the cell, under the editor. It holds the height
		// of the cell and shows nothing.
		rest: ['col-start-1 row-start-1', 'invisible truncate'],
		// The slot that holds the editor, over `rest`. A column flex stretches the
		// editor to the width of the slot, also through the `display: contents`
		// wrapper of a listbox or a date picker. Thus a consumer's `editCell`
		// control fills the cell with no width of its own. The slot centers the
		// editor in the height of the cell. An editor that is taller than the
		// slot starts at its top edge, so its first line shows. A text area
		// shows one line in the cell, so the row keeps its height. It shows
		// each line when it grows (`grown`), where the browser supports
		// `field-sizing`. Without it, the grown text area scrolls.
		//
		// In the automatic table layout, the editor is content of its column.
		// Its least width is the width that shows its value in full, with its
		// frame and icons, so the browser sizes the column to the editor on the
		// server too. A text field takes the width of its value
		// (`field-sizing: content`), not the width of 20 characters. A browser
		// without that property gives the field its default width. When the grid
		// holds the least widths (`k.fit.held`), or the column keeps a `width`
		// (`k.fit.kept`), the slot contains its inline size. A new value then
		// does not widen the column, and the editor does not overflow the cell.
		// A text area keeps the width of its `cols` (`field-sizing: fixed`), so a
		// long line does not widen the column.
		slot: [
			'col-start-1 row-start-1',
			flex.col,
			'justify-center-safe',
			'min-w-(--grid-slot-min)',
			'[contain:var(--grid-held)]',
			'[&_input]:field-sizing-content',
			'[&_textarea]:field-sizing-fixed [&_textarea]:max-h-lh [&_textarea]:overflow-hidden',
		],
		// The slot while its focused text editor grows past the cell
		// (`useGridEditGrow`). It floats over the cell from its start edge, above
		// the body cells, the pinned cells (`z-[1]`), and the sticky new-row slot
		// (`z-[3]`), and under the sticky head (`z-10`). It takes the padding of
		// the cell, so the text stays where it was, and the opaque fill of the
		// grid, so the cells under it do not show. It draws the ring of the cell
		// with focus, or the red ring of a refused value, which the host carries.
		// A text area takes the height of its content (`field-sizing: content`),
		// so it shows each line, and the width of the slot. One that is taller
		// than the space in the scroll area scrolls in the slot. The slot takes the
		// width of the host until `useGridEditGrow` sets its width. Thus the first
		// layout of the text area has the width of the cell, and the first measure
		// of the slot reads the height of its lines.
		grown: [
			'z-[4]',
			'w-full',
			'overflow-y-auto',
			'[&_textarea]:field-sizing-content [&_textarea]:max-h-none [&_textarea]:overflow-auto',
			dan.space.cell.x,
			dan.space.cell.y,
			...floatingSurface,
			...ring.line[2].inset,
			'ring-focus-600 dark:ring-focus-500',
			'focus-hue',
			...mode('in-data-invalid:ring-red-600', 'dark:in-data-invalid:ring-red-500'),
			'forced-colors:outline-[Highlight]',
		],
		// The in-cell control fills the cell width.
		input: 'w-full',
		// The floating column below the cell: the settle controls at the end edge,
		// then the message of a failed validation. Floating UI anchors it to the
		// cell and sets its least width to the width of the cell. When it flips
		// above the cell, the order turns, so the controls stay next to the cell.
		// It lets the pointer through outside its children.
		below: [
			flex.col,
			'items-end',
			'data-[side=top]:flex-col-reverse',
			dan.gap.scale.xs,
			'pointer-events-none',
			'*:pointer-events-auto',
		],
		// The settle pair of a cell-scoped session: a tab of the popover surface
		// at the end corner of the cell. No padding on the buttons: `Button`'s
		// bare icon-only floor is sized per density, and overriding it here would
		// drop the pair under the 24x24 target minimum (WCAG 2.5.8) at every
		// density, worst in a condensed grid. The gap also caps the hit areas
		// (`TouchTarget`): the two buttons split it and do not overlap.
		settle: [flex.row, 'touch-gap-x-0.5', 'p-0.5', rounded.md, ...popover, 'shadow-sm'],
		// A cell whose async commit is in flight. It signals busy the way
		// `body.settling` does for a server sort (`hannou.busy`).
		pending: busy,
		// The state of a failed validation: `base` is the message below the
		// editor, and `ring` rings the editor host of the new-row slot, whose
		// editors keep their frame. A data cell rings itself (`cell`).
		error: {
			base: [
				'self-start max-w-xs',
				rounded.sm,
				'px-1.5 py-0.5 whitespace-normal',
				size.xs,
				'text-white shadow',
				// White text on red-600 is 4.8:1 in each mode. The red-500 fill gives only
				// 3.8:1, below the 4.5:1 of WCAG 1.4.3.
				'bg-red-600',
				// The fill and the shadow are the only edge of the message over the next
				// row, and forced colors remove both.
				forced.outline,
			],
			ring: [...ring.line[2].inset, ...mode('ring-red-600', 'dark:ring-red-500'), rounded.md],
		},
	},
} as const
