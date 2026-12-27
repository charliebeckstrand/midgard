import { describe, expect, it, vi } from 'vitest'
import type { MapPointDatum } from '../../modules/map'
import { MapPlat, MapPoint, MapPoints } from '../../modules/map'
import { LocaleProvider } from '../../providers/locale'
import { allBySlot, bySlot, fireEvent, getSlot, renderUI } from '../helpers'
import { attach } from '../helpers/attach'
import { hydrate, hydrateServerRender, serverMarkup } from '../helpers/hydrate'
import { FIXTURE_GEOJSON } from '../helpers/map-geography'
import { renderNavigable } from '../helpers/map-navigable'
import { overlayPlat } from '../helpers/map-plat'
import { CLICK, KEY } from '../helpers/press'
import { MAP_RECEDE } from '../helpers/recede'
import { stubRunningTransitions } from '../helpers/running-transitions'

/** The fixture spans lon 0–30, lat 0–10, so these project inside the frame. */
const DEPOT: [number, number] = [5, 5]

const YARD: [number, number] = [15, 5]

const SITE: [number, number] = [25, 5]

/** A named dot, a named dot with no detail, and an unnamed one. */
const STOPS = [
	{ at: DEPOT, label: 'Depot', detail: '12 pallets' },
	{ at: YARD, label: 'Yard' },
	{ at: SITE },
]

/**
 * Two stops a fraction of a degree apart and one across the frame. The fixture
 * spans 30° over a 400px frame, so the pair lands ~4px apart (inside the merge
 * distance) and the third stands 260px clear of them.
 */
const BUNCHED = [
	{ at: DEPOT, label: 'Depot', detail: '12 pallets' },
	{ at: [5.3, 5] as [number, number], label: 'Annex' },
	{ at: SITE, label: 'Site' },
]

describe('MapPoints', () => {
	it('draws every dot under a single legend entry', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} />),
		)

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(3)

		expect(allBySlot(container, 'map-legend-item')).toHaveLength(1)

		expect(bySlot(container, 'map-legend-item')?.textContent).toContain('Stops')
	})

	it('lets the map go when the dot under the pointer leaves the set', () => {
		const plat = (points: MapPointDatum[]) =>
			overlayPlat(
				<>
					<MapPoints label="Fleet" detail="10 stops" points={points} cluster={false} />

					<MapPoint label="Site" at={[28, 8]} />
				</>,
			)

		const { container, rerender } = renderUI(plat(STOPS))

		const hits = allBySlot(container, 'map-points-hit')

		fireEvent.pointerEnter(hits[1] as Element, { clientX: 200, clientY: 30 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Yard')

		rerender(plat(STOPS.slice(0, 1)))

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(bySlot(container, 'map-point')?.parentElement).not.toHaveClass(MAP_RECEDE)
	})

	it('lets the map go when the pointed dot moves to a position with no image', () => {
		// Mercator puts the south pole at infinity. The other dot still draws.
		const plat = (at: [number, number]) =>
			overlayPlat(
				<MapPoints
					label="Fleet"
					points={[
						{ at, label: 'Truck' },
						{ at: SITE, label: 'Site' },
					]}
				/>,
			)

		const { container, rerender } = renderUI(plat(DEPOT))

		fireEvent.pointerEnter(allBySlot(container, 'map-points-hit')[0] as Element, {
			clientX: 60,
			clientY: 30,
		})

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Truck')

		rerender(plat([0, -90]))

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(1)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('lets the map go when the pointed set empties', () => {
		const plat = (points: MapPointDatum[]) =>
			overlayPlat(<MapPoints label="Fleet" points={points} />)

		const { container, rerender } = renderUI(plat(STOPS))

		fireEvent.pointerEnter(allBySlot(container, 'map-points-hit')[0] as Element, {
			clientX: 60,
			clientY: 30,
		})

		expect(bySlot(container, 'tooltip-content')).not.toBeNull()

		rerender(plat([]))

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('opens the entry of the set when its first dot projects', () => {
		// Mercator puts the south pole at infinity, so the first point has no image.
		const plat = (at: [number, number]) => (
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} animate>
				<MapPoints label="Fleet" points={[{ at }]} />
			</MapPlat>
		)

		const { container, rerender } = renderUI(plat([0, -90]))

		expect(bySlot(container, 'map-points')).toBeNull()

		stubRunningTransitions('scale')

		rerender(plat(DEPOT))

		expect(bySlot(container, 'map-points')?.parentElement).toHaveAttribute('data-entry')
	})

	it('registers once where a MapPoint each would register per dot', () => {
		// The whole point of the plural mark: one ledger write, one sort, one row,
		// one palette slot, however many dots.
		const singular = renderUI(
			overlayPlat(
				<>
					<MapPoint id="a" label="A" at={DEPOT} />

					<MapPoint id="b" label="B" at={YARD} />

					<MapPoint id="c" label="C" at={SITE} />
				</>,
			),
		)

		expect(allBySlot(singular.container, 'map-legend-item')).toHaveLength(3)

		const plural = renderUI(overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} />))

		expect(allBySlot(plural.container, 'map-legend-item')).toHaveLength(1)
	})

	it('reads each dot out by its own name, falling back to the group', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} />),
		)

		const hits = allBySlot(container, 'map-points-hit')

		fireEvent.pointerEnter(hits[0] as Element, { clientX: 10, clientY: 10 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Depot')

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('12 pallets')

		// A dot that names itself but carries no detail shows none: the group's
		// would describe the set, not the dot.
		fireEvent.pointerEnter(hits[1] as Element, { clientX: 20, clientY: 10 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Yard')

		// A dot with no name of its own reads the group's.
		fireEvent.pointerEnter(hits[2] as Element, { clientX: 30, clientY: 10 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Stops')
	})

	it('reports the group id, the dot index, and the stops the dot draws for', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} onClick={onClick} />),
		)

		fireEvent.click(allBySlot(container, 'map-points-hit')[1] as Element)

		// An unmerged dot stands for itself alone, so the pick and the group agree.
		expect(onClick).toHaveBeenCalledWith('fleet', 1, [1], CLICK)
	})

	it('reports the same arguments from a right-click', () => {
		const onContextMenu = vi.fn()

		const { container } = renderUI(
			overlayPlat(
				<MapPoints id="fleet" label="Stops" points={STOPS} onContextMenu={onContextMenu} />,
			),
		)

		fireEvent.contextMenu(allBySlot(container, 'map-points-hit')[2] as Element)

		expect(onContextMenu).toHaveBeenCalledWith('fleet', 2, [2])
	})

	it('walks the dots one at a time with the keyboard and picks the one it stands on', () => {
		const onClick = vi.fn()

		const { plot } = renderNavigable(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} onClick={onClick} />),
		)

		// End lands on the last dot, since the regions lead the stop list.
		fireEvent.keyDown(plot, { key: 'End' })

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(onClick).toHaveBeenCalledWith('fleet', 2, [2], KEY)

		// The dots sit west to east, so a westward step reaches the one before it.
		fireEvent.keyDown(plot, { key: 'ArrowLeft' })

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(onClick).toHaveBeenLastCalledWith('fleet', 1, [1], KEY)
	})

	it('names the dot under the cursor to a keyboard context menu', () => {
		const onContextMenu = vi.fn()

		const { plot } = renderNavigable(
			overlayPlat(
				<MapPoints id="fleet" label="Stops" points={STOPS} onContextMenu={onContextMenu} />,
			),
		)

		fireEvent.keyDown(plot, { key: 'End' })

		// The keyboard event fires at the focused plot, so the cursor names the dot.
		fireEvent.contextMenu(plot)

		expect(onContextMenu).toHaveBeenCalledExactlyOnceWith('fleet', 2, [2])
	})

	it('holds the point the cursor stands on when a zoom regroups the dots', () => {
		// At the fit the first pair stands 12px apart and merges into one summary,
		// so the far dot is the second stop. A zoom step parts the pair, and the
		// split inserts a dot before the far one.
		const points = [
			{ at: DEPOT, label: 'Depot' },
			{ at: [5.9, 5] as [number, number], label: 'Annex' },
			{ at: SITE, label: 'Site' },
		]

		const onClick = vi.fn()

		const { container, plot } = renderNavigable(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} zoom>
				<MapPoints id="fleet" label="Stops" points={points} onClick={onClick} />
			</MapPlat>,
		)

		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(1)

		fireEvent.keyDown(plot, { key: 'End' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Site')

		fireEvent.keyDown(plot, { key: '+' })

		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(0)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Site')

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(onClick).toHaveBeenLastCalledWith('fleet', 2, [2], KEY)

		// Back at the fit the pair merges again, and the cursor stays on the far dot.
		fireEvent.keyDown(plot, { key: '0' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Site')
	})

	it('holds the point a merged dot was on when a zoom parts the dots and merges them again', () => {
		// The cursor stands on Annex, the zoom out merges it into the Depot summary,
		// and the zoom in parts the pair again: the cursor comes back to Annex.
		const points = [
			{ at: DEPOT, label: 'Depot' },
			{ at: [5.9, 5] as [number, number], label: 'Annex' },
			{ at: SITE, label: 'Site' },
		]

		const onClick = vi.fn()

		const { container, plot } = renderNavigable(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} zoom>
				<MapPoints id="fleet" label="Stops" points={points} onClick={onClick} />
			</MapPlat>,
		)

		fireEvent.keyDown(plot, { key: '+' })

		fireEvent.keyDown(plot, { key: 'End' })

		fireEvent.keyDown(plot, { key: 'ArrowLeft' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Annex')

		fireEvent.keyDown(plot, { key: '0' })

		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(1)

		// The cursor stands on the summary that holds Annex, not on the far dot.
		expect(bySlot(container, 'tooltip-content')?.textContent).not.toContain('Site')

		fireEvent.keyDown(plot, { key: '+' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Annex')

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(onClick).toHaveBeenLastCalledWith('fleet', 1, [1], KEY)
	})

	it('holds a dot and a count in place and in size at a deep zoom', () => {
		// Two stops at one position, so their summary holds at every scale, and a
		// lone stop at the center of the view.
		const pile: MapPointDatum[] = [{ at: DEPOT }, { at: DEPOT }, { at: YARD }]

		const { container, plot } = renderNavigable(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} zoom={{ max: 4000 }}>
				<MapPoints id="fleet" label="Stops" points={pile} />
			</MapPlat>,
		)

		const numbers = (text: string | null | undefined) =>
			(text?.match(/-?[\d.]+/g) ?? []).map(Number)

		/** Where the lone dot starts its path, at the current zoom. */
		const dotAt = () => numbers(getSlot(container, 'map-points-dot').getAttribute('d')).slice(0, 2)

		/** The count's own position and scale. */
		const countAt = () => numbers(getSlot(container, 'map-points-count').getAttribute('transform'))

		for (let step = 0; step < 20; step++) fireEvent.keyDown(plot, { key: '+' })

		const [, , k = 0] = numbers(getSlot(container, 'map-zoom').getAttribute('transform'))

		expect(k).toBe(4000)

		// The count draws at its size in pixels: its own scale takes the zoom back.
		expect((countAt()[2] ?? 0) * k).toBeCloseTo(1, 1)

		// The hit circle draws at the exact position. The dot and the count sit on
		// it, to a tenth of a pixel on the screen.
		const hits = allBySlot(container, 'map-points-hit').map((hit) => [
			Number(hit.getAttribute('cx')),
			Number(hit.getAttribute('cy')),
		])

		const drawn = [countAt(), dotAt()]

		for (const [index, [cx = 0, cy = 0]] of hits.entries()) {
			expect(Math.abs((drawn[index]?.[0] ?? 0) - cx) * k).toBeLessThan(0.1)

			expect(Math.abs((drawn[index]?.[1] ?? 0) - cy) * k).toBeLessThan(0.1)
		}
	})

	it('reads the point under the pointer after a zoom regroups the dots', () => {
		const points = [
			{ at: DEPOT, label: 'Depot' },
			{ at: [5.9, 5] as [number, number], label: 'Annex' },
			{ at: SITE, label: 'Site' },
		]

		const { container, plot } = renderNavigable(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} zoom>
				<MapPoints id="fleet" label="Stops" points={points} />
			</MapPlat>,
		)

		const hits = allBySlot(container, 'map-points-hit')

		fireEvent.pointerEnter(hits[1] as Element, { clientX: 330, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Site')

		fireEvent.keyDown(plot, { key: '+' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Site')
	})

	it('lights the whole group when the pointer is on one dot', () => {
		// The group is the mark: pointing one dot must not dim the rest of itself,
		// which is what lets 200 dots draw under one wrapper and one dim class.
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapPoints id="fleet" label="Stops" points={STOPS} />

					<MapPoint id="far" label="Far" at={[28, 8]} />
				</>,
			),
		)

		fireEvent.pointerEnter(allBySlot(container, 'map-points-hit')[0] as Element, {
			clientX: 10,
			clientY: 10,
		})

		const group = bySlot(container, 'map-points')

		expect(group?.getAttribute('class') ?? '').not.toContain(MAP_RECEDE)

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(3)
	})

	it("draws a lone dot in its own color and a summary in the mark's", () => {
		const colored = [
			{ at: DEPOT, label: 'Depot', color: 'green' as const },
			{ at: [5.3, 5] as [number, number], label: 'Annex', color: 'red' as const },
			{ at: SITE, label: 'Site', color: 'amber' as const },
		]

		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={colored} />),
		)

		// The far stop stands alone, so it wears the color it was given.
		const lone = allBySlot(container, 'map-points-dot')[0]

		expect(lone?.getAttribute('class') ?? '').toContain('stroke-amber-600')

		// The merged pair stands for two colors at once, so it keeps the mark's
		// own slot rather than either of theirs.
		const summary = allBySlot(container, 'map-points-cluster')[0]

		const summaryClass = summary?.getAttribute('class') ?? ''

		expect(summaryClass).not.toContain('stroke-green')

		expect(summaryClass).not.toContain('stroke-red')
	})

	it('draws nothing at all when the legend toggles it off', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} />),
		)

		fireEvent.click(bySlot(container, 'map-legend-item') as Element)

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(0)
	})

	it('gives the hidden table a row per dot, not one for the set', () => {
		// The table is the parity surface: a reader must get the same per-dot
		// readout the pointer gets from the tooltip, not one row named for the
		// group. An unnamed dot is numbered within it, since a reader has no
		// position to tell two unnamed dots apart by.
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} />),
		)

		const rows = container.querySelectorAll('table tbody tr')

		const text = [...rows].map((row) => row.textContent ?? '')

		expect(text.some((row) => row.includes('Depot') && row.includes('12 pallets'))).toBe(true)

		expect(text.some((row) => row.includes('Yard'))).toBe(true)

		expect(text.some((row) => row.includes('Stops 3'))).toBe(true)
	})

	it('renders nothing for an empty set but keeps its legend row', () => {
		const { container } = renderUI(overlayPlat(<MapPoints id="fleet" label="Stops" points={[]} />))

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(0)

		expect(allBySlot(container, 'map-legend-item')).toHaveLength(1)
	})

	it('gives an empty set no row in the data table', () => {
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapPoint label="Depot" at={[15, 5]} />

					<MapPoints id="fleet" label="Stops" points={[]} />
				</>,
			),
		)

		const text = [...container.querySelectorAll('table tbody tr')].map((row) => row.textContent)

		// The table lists the point, so the set has a table to be listed in.
		expect(text.some((row) => row?.includes('Depot'))).toBe(true)

		expect(text.some((row) => row?.includes('Stops'))).toBe(false)
	})

	it('summarizes the dots the frame draws on top of one another', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={BUNCHED} />),
		)

		// The pair reads as one graded mark carrying its count; the far dot keeps
		// drawing as itself.
		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(1)

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(1)

		expect(bySlot(container, 'map-points-count')?.textContent).toBe('2')
	})

	it('reads a summary count in the number format of the locale, as its dot draws it', () => {
		// Twelve hundred stops on one spot merge into one summary.
		const crowd = Array.from({ length: 1200 }, () => ({ at: DEPOT }))

		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				{overlayPlat(<MapPoints id="fleet" label="Stops" points={crowd} />)}
			</LocaleProvider>,
		)

		expect(bySlot(container, 'map-points-count')?.textContent).toBe('1.200')

		fireEvent.pointerEnter(getSlot(container, 'map-points-hit'), { clientX: 10, clientY: 10 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('1.200')

		const row = bySlot(container, 'map-table')?.querySelector('tbody tr:last-child td')

		expect(row?.textContent).toBe('1.200')
	})

	it('numbers an unnamed stop in the number format of the locale', () => {
		// A thousand and one unnamed stops, every one of them drawn as itself.
		const fleet = Array.from({ length: 1001 }, (_, index) => ({
			at: index % 2 === 0 ? DEPOT : SITE,
		}))

		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				{overlayPlat(<MapPoints id="fleet" label="Stops" points={fleet} cluster={false} />)}
			</LocaleProvider>,
		)

		const names = bySlot(container, 'map-table')?.querySelectorAll('tbody th') ?? []

		expect([...names].at(-1)?.textContent).toBe('Stops 1.001')
	})

	it('updates the table cell when the detail of a dot changes from none to empty', () => {
		const plat = (detail?: string) =>
			overlayPlat(
				<MapPoints
					id="fleet"
					label="Stops"
					points={[{ at: DEPOT, label: 'Depot', detail }]}
					cluster={false}
				/>,
			)

		const { container, rerender } = renderUI(plat())

		const cell = () => bySlot(container, 'map-table')?.querySelector('tbody td')?.textContent

		// No detail reads the name of the kind of the mark.
		expect(cell()).not.toBe('')

		// An empty detail reads as itself, so the cell must follow it.
		rerender(plat(''))

		expect(cell()).toBe('')
	})

	it('draws every dot where the grouping is off', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={BUNCHED} cluster={false} />),
		)

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(3)

		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(0)
	})

	it('merges marks farther apart under a wider `gap`', () => {
		const { container } = renderUI(
			overlayPlat(
				<MapPoints id="fleet" label="Stops" points={BUNCHED} cluster={{ gap: 10_000 }} />,
			),
		)

		expect(allBySlot(container, 'map-points-dot')).toHaveLength(0)

		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(1)
	})

	it('reports the first stop a summary holds, and every stop under it', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={BUNCHED} onClick={onClick} />),
		)

		fireEvent.click(allBySlot(container, 'map-points-hit')[0] as Element)

		// The pick names a real point, and the group beside it names every stop the
		// one dot the reader pressed was standing for.
		expect(onClick).toHaveBeenCalledWith('fleet', 0, [0, 1], CLICK)

		// The far dot still reports its own index, though a group ahead of it holds
		// two stops: the caller counts in points, never in groups.
		fireEvent.click(allBySlot(container, 'map-points-hit')[1] as Element)

		expect(onClick).toHaveBeenLastCalledWith('fleet', 2, [2], CLICK)
	})

	it('reads a summary out as the group, by the count and the spread it holds', () => {
		const { container } = renderUI(
			overlayPlat(
				<MapPoints
					id="fleet"
					label="Stops"
					points={BUNCHED}
					cluster={{
						detail: (count, span) => `${count} stops across ${Math.round(span / 1000)} km`,
					}}
				/>,
			),
		)

		fireEvent.pointerEnter(allBySlot(container, 'map-points-hit')[0] as Element, {
			clientX: 10,
			clientY: 10,
		})

		const readout = bySlot(container, 'tooltip-content')?.textContent ?? ''

		// The set's name, never one member's: no one stop of a summary names it.
		expect(readout).toContain('Stops')

		expect(readout).not.toContain('Depot')

		expect(readout).toContain('2 stops across 33 km')
	})

	it('gives the hidden table the summary the map draws, not the dots inside it', () => {
		// The table and the tooltip read one resolver, so what a reader gets is
		// what the pointer gets: the mark that is on the map.
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={BUNCHED} />),
		)

		const text = [...container.querySelectorAll('table tbody tr')].map(
			(row) => row.textContent ?? '',
		)

		expect(text.some((row) => row.includes('Stops') && row.includes('2'))).toBe(true)

		expect(text.some((row) => row.includes('Site'))).toBe(true)
	})
})

describe('a summary names the stops it merged', () => {
	it('hands the cluster detail the merged stops own labels', () => {
		const seen: string[][] = []

		renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400}>
				<MapPoints
					label="Codes"
					points={[
						{ at: [15, 5], label: '77002' },
						{ at: [15.05, 5.05], label: '84101' },
					]}
					cluster={{
						detail: (_count, _span, labels) => {
							seen.push(labels)

							return labels.join(', ')
						},
					}}
				/>
			</MapPlat>,
		)

		// A summary is one mark downstream (one tooltip, one row) so a reader who sees a `2` can only
		// learn WHICH two from here. Before this the callback got a count and a span and nothing else.
		expect(seen.some((labels) => labels.join(', ') === '77002, 84101')).toBe(true)
	})

	it('falls back to a stops position where it has no label of its own', () => {
		const seen: string[][] = []

		renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400}>
				<MapPoints
					label="Stops"
					points={[{ at: [15, 5] }, { at: [15.05, 5.05] }]}
					cluster={{
						detail: (_count, _span, labels) => {
							seen.push(labels)

							return ''
						},
					}}
				/>
			</MapPlat>,
		)

		// The same fallback a lone dot's tooltip takes, so a stop reads identically merged or not.
		expect(seen.some((labels) => labels.join(', ') === 'Stops 1, Stops 2')).toBe(true)
	})
})

describe('a square point set', () => {
	it('caps its dots, its summaries, and its halo square, and keys a square swatch', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="depots" label="Depots" shape="square" points={BUNCHED} />, {
				selectedOverlays: [{ id: 'depots', index: 2 }],
			}),
		)

		const drawn = [
			...allBySlot(container, 'map-points-dot'),
			...allBySlot(container, 'map-points-cluster'),
			bySlot(container, 'map-points-selected'),
		]

		expect(drawn).toHaveLength(3)

		for (const shape of drawn) expect(shape?.getAttribute('stroke-linecap')).toBe('square')

		expect(
			bySlot(container, 'map-legend-item')
				?.querySelector('[data-shape]')
				?.getAttribute('data-shape'),
		).toBe('square')
	})

	it('keeps the round cap and the circle swatch by default', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints id="fleet" label="Stops" points={STOPS} />),
		)

		for (const dot of allBySlot(container, 'map-points-dot')) {
			expect(dot.getAttribute('stroke-linecap')).toBe('round')
		}

		expect(
			bySlot(container, 'map-legend-item')
				?.querySelector('[data-shape]')
				?.getAttribute('data-shape'),
		).toBe('circle')
	})
})

describe('a point with a shape of its own', () => {
	it('draws in its own shape, and a mixed summary takes the shape of the mark', () => {
		const { container } = renderUI(
			overlayPlat(
				<MapPoints
					id="trips"
					label="Records"
					shape="square"
					points={[
						{ at: DEPOT, label: 'Depot', shape: 'circle' },
						{ at: [5.3, 5], label: 'Annex', shape: 'square' },
						{ at: SITE, label: 'Site', shape: 'circle' },
					]}
				/>,
			),
		)

		expect(bySlot(container, 'map-points-dot')?.getAttribute('stroke-linecap')).toBe('round')

		expect(bySlot(container, 'map-points-cluster')?.getAttribute('stroke-linecap')).toBe('square')
	})

	it('gives a summary the shape that its members share', () => {
		const { container } = renderUI(
			overlayPlat(
				<MapPoints
					id="fleet"
					label="Stops"
					shape="square"
					points={BUNCHED.map((point) => ({ ...point, shape: 'circle' as const }))}
				/>,
			),
		)

		expect(bySlot(container, 'map-points-cluster')?.getAttribute('stroke-linecap')).toBe('round')
	})
})

describe('the readout of a point with a paint of its own', () => {
	it('keys the swatch of the tooltip to the dot under the pointer', () => {
		const { container } = renderUI(
			overlayPlat(
				<MapPoints
					id="records"
					label="Records"
					shape="square"
					points={[
						{ at: DEPOT, label: 'Depot', detail: 'Lisbon', shape: 'circle', color: 'green' },
						{ at: SITE, label: 'Site', detail: 'Porto' },
					]}
				/>,
			),
		)

		const hits = allBySlot(container, 'map-points-hit')

		const swatch = () => bySlot(getSlot(container, 'tooltip-content'), 'swatch')

		fireEvent.pointerEnter(hits[0] as Element, { clientX: 10, clientY: 10 })

		expect(swatch()?.getAttribute('data-shape')).toBe('circle')

		expect(swatch()?.getAttribute('class') ?? '').toContain('text-green')

		// A dot that takes the paint of the mark keys the swatch of the mark.
		fireEvent.pointerEnter(hits[1] as Element, { clientX: 30, clientY: 10 })

		expect(swatch()?.getAttribute('data-shape')).toBe('square')

		expect(swatch()?.getAttribute('class') ?? '').not.toContain('text-green')
	})
})

describe('a square MapPoint', () => {
	it('caps its dot and its halo square', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoint id="depot" label="Depot" shape="square" at={DEPOT} />, {
				selectedOverlays: [{ id: 'depot', index: 0 }],
			}),
		)

		expect(bySlot(container, 'map-point')?.getAttribute('stroke-linecap')).toBe('square')

		expect(bySlot(container, 'map-point-selected')?.getAttribute('stroke-linecap')).toBe('square')
	})

	it('rounds its corners, as the square Swatch does', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoint id="depot" label="Depot" shape="square" at={DEPOT} />),
		)

		const dot = bySlot(container, 'map-point')

		// A closed square, whose round joins are the corners.
		expect(dot?.getAttribute('d')).toMatch(/Z/)

		expect(dot?.getAttribute('stroke-linejoin')).toBe('round')
	})

	it('hydrates the dots that the server drew before the box is measured', () => {
		// No width: the server draws the groups of every width (see
		// `map-points-server-markup`). The hydration renders the same groups.
		const { onRecoverableError, consoleError, container } = hydrateServerRender(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON}>
				<MapPoints id="stops" label="Stops" color="blue" points={BUNCHED} />
			</MapPlat>,
		)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(allBySlot(container, 'map-points-dot').length).toBeGreaterThan(0)
	})

	it.each([
		['the box is not measured', undefined],
		['the width is fixed', 200],
	])(
		'hydrates where the last digits of the projection differ from the server, and %s',
		(_, width) => {
			// `nudge` moves each position by the last digits, as another JavaScript engine projects it.
			const geography = (nudge: number) => ({
				...FIXTURE_GEOJSON,
				features: FIXTURE_GEOJSON.features.map((feature) => ({
					...feature,
					geometry: {
						type: 'Polygon' as const,
						coordinates: (feature.geometry as { coordinates: number[][][] }).coordinates.map(
							(ring) => ring.map((position) => position.map((ordinate) => ordinate * (1 + nudge))),
						),
					},
				})),
			})

			const plat = (nudge: number) => (
				<MapPlat aria-label="Test map" geography={geography(nudge)} width={width} nameRegions>
					<MapPoints
						id="stops"
						label="Stops"
						color="blue"
						points={BUNCHED.map(({ at: [lon, lat], ...stop }) => ({
							...stop,
							at: [lon + nudge, lat + nudge] as [number, number],
						}))}
					/>

					<MapPoint id="site" label="Site" at={[12.3 + nudge, 6.1 + nudge]} />
				</MapPlat>
			)

			const container = attach(serverMarkup(plat(0)))

			const { consoleError } = hydrate(container, plat(4e-15))

			expect(allBySlot(container, 'map-points-dot').length).toBeGreaterThan(0)

			expect(consoleError).not.toHaveBeenCalled()
		},
	)
})
