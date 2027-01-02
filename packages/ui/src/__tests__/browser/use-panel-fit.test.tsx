import type { ReactNode, Ref } from 'react'
import { useImperativeHandle } from 'react'
import { describe, expect, it, onTestFinished } from 'vitest'
import type { PanelFitOptions } from '../../hooks/use-panel-fit'
import { usePanelFit } from '../../hooks/use-panel-fit'
import type { PanelCeiling } from '../../hooks/use-panel-resize'
import type { MotionHeightHost } from '../../primitives/motion/context'
import { frame, frames, renderUI, screen, waitFor } from '../helpers'
import { resizeObserverLoopErrors } from './helpers/resize-observer-loop'
import { hasIntermediate, sampleTravel, sampleUntil } from './helpers/sample'

/**
 * Real-browser cases of {@link usePanelFit}: the observer, the travel, and the
 * host of a content motion. The hook decides from layout and from frames, and
 * jsdom has neither. `geometry/drawer-fit-travel.test.tsx` holds the travel of
 * a fit Drawer, and `reduced-motion/drawer-fit-travel.test.tsx` holds the
 * result for a reader who asks for reduced motion.
 *
 * A travel pins the panel with an inline height. A panel that adopts a height
 * keeps no inline height. Thus each case reads `style.height` to tell the two
 * apart.
 */

const CEILING: PanelCeiling = () => 10_000

/** The `max-height` of the panel. */
const readCap: PanelCeiling = (node) => Number.parseFloat(getComputedStyle(node).maxHeight)

/** A linear travel that is long enough for a case to act during it. */
const TRAVEL = { duration: 0.4, ease: 'linear' } as const

type ProbeProps = {
	enabled?: boolean
	dragged?: boolean
	getCeiling?: PanelCeiling
	transition?: PanelFitOptions['transition']
	/** Gets the host that the content of the panel tells of its motions. */
	ref?: Ref<MotionHeightHost>
	children?: ReactNode
}

function Probe({
	enabled = true,
	dragged = false,
	getCeiling = CEILING,
	transition = TRAVEL,
	ref,
	children,
}: ProbeProps) {
	const fit = usePanelFit({ enabled, dragged, getCeiling, transition })

	useImperativeHandle(ref, () => fit.host, [fit.host])

	return (
		// The box that the panel docks in. As the root of an overlay, it does not take
		// its height from the panel.
		<div data-testid="box" style={{ position: 'relative', height: 1000 }}>
			<div ref={fit.ref} data-testid="panel" style={{ width: 400 }}>
				{children ?? <div data-testid="content" style={{ height: 100 }} />}
			</div>
		</div>
	)
}

const panel = () => screen.getByTestId('panel')

const content = () => screen.getByTestId('content')

/** Reads the inline height of the panel at the end of each of `count` frames. */
async function readPins(count = 5): Promise<string[]> {
	const pins: string[] = []

	for (let index = 0; index < count; index++) {
		await frame()

		pins.push(panel().style.height)
	}

	return pins
}

const NO_PIN = ['', '', '', '', '']

/** Renders the probe, and waits for the first delivery, which gives the rest box. */
async function renderRested(props: ProbeProps = {}) {
	const view = renderUI(<Probe {...props} />)

	await frames()

	return view
}

describe('usePanelFit (real browser)', () => {
	it('adopts the height that comes with a wider panel, with no travel', async () => {
		await renderRested({ children: <div style={{ aspectRatio: '4' }} /> })

		panel().style.width = '800px'

		expect(await readPins()).toEqual(NO_PIN)

		expect(panel().getBoundingClientRect().height).toBe(200)
	})

	// The cap already took the panel down. A travel would show nothing, and its pin
	// would hold the panel when the cap goes back up.
	it('writes no height when the ceiling of the panel comes down', async () => {
		await renderRested({ getCeiling: readCap })

		panel().style.maxHeight = '60px'

		expect(await readPins()).toEqual(NO_PIN)
	})

	// The box around the panel takes the panel along, as when the keyboard goes
	// down. A travel would hold the panel and let go of it late.
	it('follows a ceiling that goes up, and then travels with its content', async () => {
		await renderRested({ getCeiling: readCap })

		for (const cap of ['60px', '80px', '200px']) {
			panel().style.maxHeight = cap

			expect(await readPins(2)).toEqual(['', ''])
		}

		expect(panel().getBoundingClientRect().height).toBe(100)

		content().style.height = '50px'

		expect((await readPins()).at(-1)).not.toBe('')
	})

	// The box grows away from the panel, and the panel keeps its height. The panel
	// is then below its ceiling, and the content moves it from there.
	it('reads the ceiling again when only the box around the panel grows', async () => {
		await renderRested({ getCeiling: (_, extent) => extent })

		screen.getByTestId('box').style.height = '100px'

		await waitFor(() => expect(panel()).toHaveAttribute('data-full'))

		screen.getByTestId('box').style.height = '300px'

		await waitFor(() => expect(panel()).not.toHaveAttribute('data-full'))

		content().style.height = '50px'

		expect((await readPins()).at(-1)).not.toBe('')
	})

	it('reads a ceiling that goes up by a part of a pixel as the same ceiling', async () => {
		await renderRested({ getCeiling: readCap })

		panel().style.maxHeight = '60px'

		await frames()

		panel().style.maxHeight = '60.4px'

		content().style.height = '20px'

		expect((await readPins()).at(-1)).not.toBe('')
	})

	// The pin holds the panel during its travel, so a ceiling that goes up then
	// does not take the panel along.
	it('travels to a ceiling that went up during a travel', async () => {
		await renderRested({ getCeiling: readCap })

		panel().style.maxHeight = '60px'

		content().style.height = '20px'

		await waitFor(() => expect(panel().getBoundingClientRect().height).toBe(20))

		await waitFor(() => expect(panel().style.height).toBe(''))

		content().style.height = '100px'

		await frames()

		expect(panel().style.height).not.toBe('')

		panel().style.maxHeight = '200px'

		const heights = await sampleTravel(panel(), 60, 100)

		expect(hasIntermediate(heights, 60, 100)).toBe(true)
	})

	it('writes no height while a drag holds the panel', async () => {
		const { rerender } = await renderRested()

		rerender(<Probe dragged />)

		// An observer that the drag leaves running takes its rest box first.
		await frames()

		content().style.height = '250px'

		expect(await readPins()).toEqual(NO_PIN)
	})

	it('stops a travel when the fit stands down, and leaves no pin', async () => {
		const { rerender } = await renderRested()

		content().style.height = '300px'

		await sampleUntil(
			() => panel().style.height,
			(pin) => pin !== '',
		)

		rerender(<Probe enabled={false} />)

		expect(await readPins()).toEqual(NO_PIN)
	})

	// The observer can deliver after the commit that ends the fit and before the
	// effect that stops it.
	it('keeps the mark that a fixed height rendered', async () => {
		const { rerender } = await renderRested()

		panel().setAttribute('data-full', '')

		content().style.height = '10500px'

		await frames()

		content().style.height = '100px'

		await frames()

		rerender(<Probe enabled={false} />)

		expect(panel()).toHaveAttribute('data-full', '')
	})

	it('marks a panel a fraction of a pixel below its ceiling', async () => {
		await renderRested({ children: <div style={{ height: 9999.5 }} /> })

		expect(panel()).toHaveAttribute('data-full')
	})

	it('marks a panel at its ceiling, and removes the mark below it', async () => {
		await renderRested({ children: <div data-testid="content" style={{ height: 10_500 }} /> })

		expect(panel()).toHaveAttribute('data-full')

		content().style.height = '100px'

		await waitFor(() => expect(panel()).not.toHaveAttribute('data-full'))
	})

	// The mark squares the corner as the panel leaves for the edge of the screen.
	it('marks a panel at the start of its travel to the ceiling', async () => {
		await renderRested()

		content().style.height = '10500px'

		await sampleUntil(
			() => panel().style.height,
			(pin) => pin !== '',
		)

		expect(panel()).toHaveAttribute('data-full')
	})

	describe('content that changes during a travel', () => {
		const readHeight = () => panel().getBoundingClientRect().height

		/** The height that the travel gives the panel, and `NaN` while no travel runs. */
		const readPin = () => Number.parseFloat(panel().style.height)

		it('turns the panel around at once, and leaves no pin', async () => {
			await renderRested()

			content().style.height = '500px'

			const turn = await sampleUntil(readPin, (height) => height > 150)

			content().style.height = '50px'

			const heights: number[] = []

			await sampleUntil(
				() => {
					heights.push(readHeight())

					return panel().style.height
				},
				(pin) => pin === '',
			)

			// One frame can pass between the last read and the change.
			expect(Math.max(...heights)).toBeLessThan(turn + 100)

			expect(hasIntermediate(heights, 50, turn)).toBe(true)

			expect(heights.at(-1)).toBe(50)
		})

		it('goes on to the height of rows that came during the travel', async () => {
			await renderRested({ children: <div data-testid="content" /> })

			const addRow = () => {
				const row = document.createElement('div')

				row.style.height = '100px'

				content().append(row)
			}

			addRow()

			await sampleUntil(readPin, (height) => height > 20)

			addRow()

			// The travel passes the height of one row with no stop, so the pin stays.
			await sampleUntil(readHeight, (height) => {
				expect(panel().style.height).not.toBe('')

				return height > 110
			})

			await waitFor(() => expect(panel().style.height).toBe(''))

			expect(readHeight()).toBe(200)
		})

		// The observer of a part inside the panel changes the content in its callback, as a map
		// does with its shapes. The style gives back a height of six digits, and the panel rests
		// at one with more. A pin from the style would thus resize the part in its own delivery.
		it('keeps the height of the panel to the last digit as it turns', async () => {
			await renderRested({
				children: (
					<>
						<div data-testid="content" style={{ height: 300.484375 }} />
						<div data-testid="part" style={{ position: 'absolute', inset: 0 }} />
					</>
				),
			})

			panel().style.position = 'relative'

			await frames()

			expect(readHeight()).toBe(300.484375)

			const errors = resizeObserverLoopErrors()

			const changing = content()

			// The first delivery has the new height of the content, and the panel pins itself to its
			// old height there. The next one, in the same frame, has the height of the pin.
			const observer = new ResizeObserver(([entry]) => {
				if (entry?.contentRect.height === 300.484375) changing.dataset.tick = 'pinned'
			})

			observer.observe(screen.getByTestId('part'))

			onTestFinished(() => observer.disconnect())

			await frames()

			delete changing.dataset.tick

			changing.style.height = '500px'

			await sampleUntil(readPin, (height) => height > 320)

			await waitFor(() => expect(panel().style.height).toBe(''))

			expect(readHeight()).toBe(500)

			expect(changing).toHaveAttribute('data-tick')

			expect(errors).toEqual([])
		})

		it('keeps its speed to a height that is further the same way', async () => {
			// Slow, so the speed of a start from rest is far from that of the travel.
			await renderRested({ transition: { type: 'spring', stiffness: 4, damping: 4 } })

			/** The mean speed over a few frames, in pixels per second. */
			const readSpeed = async () => {
				const from = { height: readHeight(), time: performance.now() }

				await frames(4)

				return ((readHeight() - from.height) * 1000) / (performance.now() - from.time)
			}

			content().style.height = '1100px'

			await sampleUntil(readPin, (height) => height > 400)

			const speed = await readSpeed()

			content().style.height = '2100px'

			expect(await readSpeed()).toBeGreaterThan(speed * 0.7)
		})
	})

	describe('content that moves its own height', () => {
		const host: { current: MotionHeightHost | null } = { current: null }

		const move = () => {
			if (!host.current) throw new Error('The probe gave no host.')

			return host.current.move()
		}

		it('follows each frame of the motion, and takes the landed box as its rest', async () => {
			await renderRested({ ref: host })

			const end = move()

			for (const height of [120, 140, 160]) {
				content().style.height = `${height}px`

				await frame()
			}

			// The motion lands in the task that writes its last height, before the
			// observer delivers that height.
			content().style.height = '180px'

			end()

			expect(await readPins()).toEqual(NO_PIN)
		})

		it('counts a second call of the end function as nothing', async () => {
			await renderRested({ ref: host })

			const end = move()

			end()

			end()

			const endNext = move()

			content().style.height = '200px'

			expect(await readPins()).toEqual(NO_PIN)

			endNext()
		})

		it('travels to the height that the content took during a travel', async () => {
			await renderRested({ ref: host })

			content().style.height = '200px'

			await sampleUntil(
				() => panel().style.height,
				(pin) => pin !== '',
			)

			// The panel is pinned, so the observer sees no change of the content.
			// The re-read on the arrival finds it.
			const end = move()

			content().style.height = '300px'

			const samples = await sampleTravel(panel(), 200, 300)

			end()

			expect(hasIntermediate(samples, 200, 300)).toBe(true)
		})
	})
})
