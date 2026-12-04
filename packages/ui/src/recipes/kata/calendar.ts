/**
 * Calendar kata: the unit of the `<Calendar>` month grid and its month/year
 * picker. The `base`, `header`, `footer`, `weekday`, and `picker.grid` slots
 * take the step of the nearest density scope through stepped classes. The
 * `grid`, `days`, `day`, and `picker.current` slots are static. The
 * `day.active` slot holds the state classes of a day, and the `inner`,
 * `start`, and `end` axes of the `day.range` slot give the classes of a range
 * band. The `day.marked`, `day.mark`, and `day.label` slots are the selected
 * day that holds a `Mark`, its mark, and its label. `skeleton` is an extra.
 */
import { defineScale } from '../../core/density'
import { defineKata, mode } from '../../core/recipe'
import { dan, iro, kokkaku, narabi, sen } from '../kiso'

const { hover, palette, text } = iro
const { flex, touch } = narabi
const { focus, forced } = sen

/**
 * On a coarse pointer, the width gives each day a cell of 40, 44, or 48 px, so
 * the cells step as the density does. The root sets the height of a day row in
 * `--ui-calendar-day`, and the day grid and the skeleton read it.
 */
const base = [
	'inline-flex flex-col',
	'select-none',
	dan.size.calendar.width,
	dan.size.calendar.touch,
	dan.size.calendar.day,
	dan.size.calendar.cell,
]

const header = [flex.row, 'justify-between', dan.space.calendar.header.bottom]

const footer = [flex.row, 'justify-center', dan.gap.default]

/**
 * The cells of the picker touch, and each cell has the touch pitch
 * (`touch.pitch`). The popover of the picker has no fixed width, so on a
 * coarse pointer each column takes the floor. On a coarse pointer, each month
 * or year fills the width of its column, so the hit areas meet.
 */
const pickerGrid = [
	'grid grid-cols-3 pointer-coarse:grid-cols-[repeat(3,minmax(2.75rem,1fr))]',
	'pointer-coarse:*:w-full',
	dan.space.tab.x,
	touch.pitch,
]

/**
 * The listbox of the days. The days touch, so the hit area of each day keeps
 * to the day (`touch.flush`). On a coarse pointer, each day fills its square
 * cell, so the hit areas tile the grid.
 *
 * The grid has six rows of a fixed height, the rows of a month that spans six
 * weeks. Thus each month, and the grid with no days that the server renders
 * before the calendar reads the clock, has the same box.
 *
 * The grid is a stacking context, so a marked day can go under the other days
 * while its mark travels and stay over the surface of the calendar.
 */
const days = [
	'group/days col-span-7 grid grid-cols-7 grid-rows-[repeat(6,var(--ui-calendar-day))] isolate',
	touch.flush.x,
	touch.flush.y,
]

const weekday = [
	flex.row,
	'justify-center',
	'w-full aspect-square',
	'font-medium',
	text.muted,
	dan.text.small,
]

export const k = defineKata(
	{
		base,
		slots: {
			grid: 'grid grid-cols-7',
			days,
			header,
			footer,
			picker: {
				slots: {
					grid: pickerGrid,
					// The cell of the current month or year, when it is not the selected cell.
					current: ['font-semibold', palette.soft.blue, hover.soft.blue],
				},
			},
			weekday,
			day: {
				// On a coarse pointer, the day is a square of the width of its column.
				// Forced colors remove the fill that tells the selected day from today. The
				// selected day then takes the `Highlight` pair, as a selected option does.
				// The pair is not adjusted, so the browser paints no `Canvas` plate behind
				// the label, and the pair wins with `!` over each fill and hover step.
				base: [
					'w-full ring-inset',
					'pointer-coarse:h-auto pointer-coarse:aspect-square',
					// While a mark travels, the ink fades between the two rungs, so the label
					// does not step to the selected ink before the mark arrives. With no travel,
					// the ink steps with the fill.
					'motion-safe:group-has-data-traveling/days:transition-[color]',
					'motion-safe:group-has-data-traveling/days:duration-300',
					'motion-safe:group-has-data-traveling/days:ease-out',
					'forced-colors:aria-selected:forced-color-adjust-none',
					'forced-colors:aria-selected:bg-[Highlight]! forced-colors:aria-selected:text-[HighlightText]!',
				],
				slots: {
					// The selected day of a calendar that selects one day: the day is plain,
					// and its `Mark` paints the solid fill and travels to the next day. The
					// label takes the ink of the fill. Under forced colors, the mark takes the
					// `Highlight` of the selected day.
					// A day is a stacking context, so while the mark travels, the day goes under
					// the other days and their labels paint over the mark.
					marked: [
						'group/day text-white dark:text-white has-data-traveling:-z-1',
						// The mark covers the inset ring of a plain day, so the focus ring of a
						// marked day is outside the day, as on a solid day. The day keeps its
						// colors under forced colors, so the ring takes `CanvasText` there.
						'focus-visible:outline-solid',
						...focus.ring,
						'forced-colors:focus-visible:outline-[CanvasText]',
					],
					// The mark darkens on hover, as a solid day does.
					mark: [
						dan.radius.button,
						...mode('bg-blue-600', 'dark:bg-blue-600'),
						'group-[:hover:not(:disabled,[data-disabled])]/day:bg-blue-700',
						forced.mark,
					],
					// The label of a marked day paints over the mark.
					label: 'relative z-1',
					// The ring of the active cell or control. Focus stays on the grid, so the
					// ring is virtual. Under forced colors, the ring stays outside the day in
					// `CanvasText`, so it does not take the outline of a day in a range.
					active: [
						...focus.virtual,
						'forced-colors:outline-offset-2 forced-colors:outline-[CanvasText]',
					],
					// Each endpoint squares the corners that face the band, and a day inside
					// the band squares each corner. The sides are logical, so the corners
					// mirror with the grid in a right-to-left region.
					range: {
						// A day between the endpoints is selected too, but under forced colors
						// it takes a 2 px `Highlight` outline in place of the fill of an
						// endpoint, so the endpoints stay apart from the band. The outline is
						// on the `::after` box, so the ring of the active day, which is the
						// outline of the day, does not replace it.
						inner: {
							true: [
								'rounded-none',
								'forced-colors:aria-selected:forced-color-adjust-auto',
								'forced-colors:aria-selected:bg-transparent! forced-colors:aria-selected:text-[CanvasText]!',
								"forced-colors:after:content-['']",
								'forced-colors:after:pointer-events-none forced-colors:after:absolute forced-colors:after:inset-0',
								'forced-colors:after:outline-solid forced-colors:after:outline-2',
								'forced-colors:after:-outline-offset-2 forced-colors:after:outline-[Highlight]',
							],
							false: '',
						},
						start: { true: 'rounded-e-none', false: '' },
						end: { true: 'rounded-s-none', false: '' },
					},
				},
			},
		},
	},
	{ skeleton: kokkaku.calendar },
)

/**
 * The size scale of {@link Calendar}: `sm`, `md`, and `lg`, the steps of its
 * width and its header margin. In an `xs` or `xl` scope, the calendar opens a scope at its inner
 * neighbor (`useDensityScale`), so its header margin, gap, text, and buttons
 * take a step of the scale.
 */
export const scale = defineScale(dan.size.calendar.width, dan.space.calendar.header.bottom)
