import { describe, expect, it } from 'vitest'
import type { PlotTabStopProps } from '../../hooks/use-plot-tab-stop'
import { usePlotTabStop } from '../../hooks/use-plot-tab-stop'
import { fireEvent, renderUI, screen } from '../helpers'

/** A region with a live cursor, so Escape leaves it. */
function Region({ label }: { label: string }) {
	const { leave, onBlur } = usePlotTabStop(true, () => {})

	// The modules spread the tab stop onto the region in the same way.
	const tabStop: PlotTabStopProps = {
		tabIndex: 0,
		onKeyDown: (event) => {
			if (event.key === 'Escape') leave(event, false)
		},
		onBlur,
	}

	return <div role="img" aria-label={label} {...tabStop} />
}

/** One region and a control after it. */
function Plot() {
	return (
		<>
			<Region label="Plot" />
			<button type="button">After</button>
		</>
	)
}

/** Renders the plot, focuses its region, and leaves it with Escape. */
function leaveRegion() {
	renderUI(<Plot />)

	const region = screen.getByRole('img')

	region.focus()

	fireEvent.keyDown(region, { key: 'Escape' })

	expect(document.activeElement).toBe(document.body)

	return region
}

describe('usePlotTabStop', () => {
	it('returns the next forward Tab to the region after Escape', () => {
		const region = leaveRegion()

		expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(false)

		expect(document.activeElement).toBe(region)
	})

	it.each([
		['a second Escape', { key: 'Escape' }],
		['an arrow key', { key: 'ArrowDown' }],
		['a held Escape that repeats', { key: 'Escape', repeat: true }],
	])('keeps the Tab return through %s on the body', (_name, key) => {
		const region = leaveRegion()

		fireEvent.keyDown(document.body, key)

		expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(false)

		expect(document.activeElement).toBe(region)
	})

	it('cedes the Tab return on a Shift+Tab', () => {
		leaveRegion()

		expect(fireEvent.keyDown(document.body, { key: 'Tab', shiftKey: true })).toBe(true)

		expect(document.activeElement).toBe(document.body)

		// The catch is gone, so a later Tab is the browser's.
		expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(true)

		expect(document.activeElement).toBe(document.body)
	})

	it('cedes the Tab return when focus moved elsewhere', () => {
		leaveRegion()

		const after = screen.getByRole('button', { name: 'After' })

		after.focus()

		expect(fireEvent.keyDown(after, { key: 'Tab' })).toBe(true)

		expect(document.activeElement).toBe(after)

		// The catch is gone, so a Tab from the body later is the browser's too.
		after.blur()

		expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(true)

		expect(document.activeElement).toBe(document.body)
	})

	it('drops the Tab return of a region when a click moves focus to another region', () => {
		renderUI(
			<>
				<Region label="First" />
				<Region label="Second" />
			</>,
		)

		const first = screen.getByRole('img', { name: 'First' })

		const second = screen.getByRole('img', { name: 'Second' })

		first.focus()

		fireEvent.keyDown(first, { key: 'Escape' })

		// A click moves focus with no key press.
		second.focus()

		fireEvent.keyDown(second, { key: 'Escape' })

		expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(false)

		expect(document.activeElement).toBe(second)
	})
})
