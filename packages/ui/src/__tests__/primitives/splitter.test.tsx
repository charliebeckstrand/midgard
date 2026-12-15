import { fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SplitterGrowth } from '../../primitives/splitter/splitter'
import { Splitter } from '../../primitives/splitter/splitter'
import type { Orientation } from '../../types/orientation'
import { renderUI, screen } from '../helpers'

/** Renders a splitter at 40 in 10 to 80, and gives the value that each key sets. */
function renderKeys({
	orientation = 'vertical',
	grows,
	dir = 'ltr',
	min = 10,
	max = 80,
}: {
	orientation?: Orientation
	grows?: SplitterGrowth
	dir?: 'ltr' | 'rtl'
	min?: number
	max?: number
} = {}) {
	const onValueChange = vi.fn()

	const onKeyDown = vi.fn()

	renderUI(
		<div dir={dir}>
			<Splitter
				label="Resize"
				orientation={orientation}
				value={40}
				min={Number.isFinite(min) ? min : undefined}
				max={Number.isFinite(max) ? max : undefined}
				step={2}
				pageStep={8}
				grows={grows}
				onValueChange={onValueChange}
				onKeyDown={onKeyDown}
			/>
		</div>,
	)

	const splitter = screen.getByRole('separator', { name: 'Resize' })

	/** Presses `key`, and gives the value that it set, or `null` when it set none. */
	function press(key: string, init: Partial<KeyboardEventInit> = {}): number | null {
		onValueChange.mockClear()

		fireEvent.keyDown(splitter, { key, ...init })

		return onValueChange.mock.calls[0]?.[0] ?? null
	}

	return { splitter, press, onKeyDown }
}

describe('Splitter', () => {
	it('gives its range and its value to the separator', () => {
		renderUI(
			<Splitter
				label="Resize"
				orientation="vertical"
				value={40}
				min={10}
				max={80}
				step={1}
				onValueChange={() => {}}
			/>,
		)

		const splitter = screen.getByRole('separator', { name: 'Resize' })

		expect(splitter).toHaveAttribute('aria-valuenow', '40')

		expect(splitter).toHaveAttribute('aria-valuemin', '10')

		expect(splitter).toHaveAttribute('aria-valuemax', '80')
	})

	// Without a maximum, the ARIA default of 100 applies, and a width of 320
	// pixels is out of the range of the separator.
	it('keeps a value with no maximum in its range', () => {
		renderUI(
			<Splitter
				label="Resize"
				orientation="vertical"
				value={320}
				min={40}
				valueText="320 px"
				step={1}
				onValueChange={() => {}}
			/>,
		)

		const splitter = screen.getByRole('separator', { name: 'Resize' })

		expect(Number(splitter.getAttribute('aria-valuemax'))).toBeGreaterThanOrEqual(320)

		expect(splitter).toHaveAttribute('aria-valuetext', '320 px')
	})

	describe('keys', () => {
		it.each([
			['ArrowRight', 42],
			['ArrowLeft', 38],
			['PageUp', 48],
			['PageDown', 32],
			['Home', 10],
			['End', 80],
		])('sets the value of %s', (key, value) => {
			expect(renderKeys().press(key)).toBe(value)
		})

		it('takes the page step with Shift and an arrow', () => {
			const { press } = renderKeys()

			expect(press('ArrowRight', { shiftKey: true })).toBe(48)

			expect(press('ArrowLeft', { shiftKey: true })).toBe(32)
		})

		// The pane before the splitter is on the right of a right-to-left layout, and the
		// edge moves with the arrow on screen.
		it('mirrors the horizontal arrows in a right-to-left layout', () => {
			const { press } = renderKeys({ dir: 'rtl' })

			expect(press('ArrowLeft')).toBe(42)

			expect(press('ArrowRight')).toBe(38)
		})

		it('grows toward the start when it says so', () => {
			const { press } = renderKeys({ grows: 'start' })

			expect(press('ArrowLeft')).toBe(42)
		})

		// A sheet on the right grows to the left in each layout.
		it.each(['ltr', 'rtl'] as const)('keeps a physical side in a %s layout', (dir) => {
			const { press } = renderKeys({ grows: 'left', dir })

			expect(press('ArrowLeft')).toBe(42)

			expect(press('ArrowRight')).toBe(38)
		})

		it('reads the vertical arrows on a horizontal splitter', () => {
			const { press } = renderKeys({ orientation: 'horizontal' })

			expect(press('ArrowDown')).toBe(42)

			expect(press('ArrowUp')).toBe(38)

			expect(press('ArrowRight')).toBeNull()
		})

		it('grows a horizontal splitter upward when it grows toward the start', () => {
			expect(renderKeys({ orientation: 'horizontal', grows: 'start' }).press('ArrowUp')).toBe(42)
		})

		it('clamps a step into the range', () => {
			const { press } = renderKeys({ max: 41 })

			expect(press('PageUp')).toBe(41)
		})

		it('sets no value at the bound that it already stands on, and still takes the key', () => {
			const { splitter, press } = renderKeys({ max: 40 })

			expect(press('ArrowRight')).toBeNull()

			expect(fireEvent.keyDown(splitter, { key: 'End' })).toBe(false)
		})

		// A drag leaves the sizes fractional. End must reach the exact bound, and the
		// reader hears whole numbers.
		it('steps on the exact value and bounds, and reports them rounded', () => {
			const onValueChange = vi.fn()

			renderUI(
				<Splitter
					label="Resize"
					orientation="vertical"
					value={59.6}
					min={0.4}
					max={60.4}
					step={5}
					onValueChange={onValueChange}
				/>,
			)

			const splitter = screen.getByRole('separator', { name: 'Resize' })

			expect(splitter).toHaveAttribute('aria-valuenow', '60')

			expect(splitter).toHaveAttribute('aria-valuemin', '0')

			expect(splitter).toHaveAttribute('aria-valuemax', '60')

			fireEvent.keyDown(splitter, { key: 'End' })

			expect(onValueChange).toHaveBeenLastCalledWith(60.4)

			fireEvent.keyDown(splitter, { key: 'Home' })

			expect(onValueChange).toHaveBeenLastCalledWith(0.4)
		})

		it.each([
			['Home', { min: Number.NEGATIVE_INFINITY }, 32],
			['End', { max: Number.POSITIVE_INFINITY }, 48],
		])('moves %s one page step toward a bound that is not given', (key, bounds, value) => {
			expect(renderKeys(bounds).press(key)).toBe(value)
		})

		it('takes a key that it moves on, and leaves the others to the page', () => {
			const { splitter } = renderKeys()

			expect(fireEvent.keyDown(splitter, { key: 'ArrowRight' })).toBe(false)

			expect(fireEvent.keyDown(splitter, { key: 'ArrowUp' })).toBe(true)

			expect(fireEvent.keyDown(splitter, { key: 'Enter' })).toBe(true)
		})

		// A chord with Ctrl, Meta, or Alt is for the browser: Alt+Left goes back in the history.
		it.each([
			['Ctrl', { ctrlKey: true }],
			['Meta', { metaKey: true }],
			['Alt', { altKey: true }],
		])('leaves an arrow with %s to the browser', (_name, modifier) => {
			const { splitter, press } = renderKeys()

			expect(press('ArrowLeft', modifier)).toBeNull()

			expect(fireEvent.keyDown(splitter, { key: 'ArrowLeft', ...modifier })).toBe(true)
		})

		it('runs the handler of the handle first, which cannot cancel the keys', () => {
			const { press, onKeyDown } = renderKeys()

			onKeyDown.mockImplementation((event: KeyboardEvent) => event.preventDefault())

			expect(press('ArrowRight')).toBe(42)

			expect(onKeyDown).toHaveBeenCalled()
		})
	})
})
