import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, vi } from 'vitest'
import { it } from '../../__tests__/helpers/fake-clock'
import TileErrors from '../pages/modules/dashboard/tile-errors.tsx'
import GridErrorState from '../pages/modules/grid/state/error.tsx'
import GridLoadError from '../pages/modules/grid/virtualization/load-error.tsx'

// The examples that show an error state. Each state renders, so the page smoke
// test and a browser check read it, and the way out of it works.

describe('the Tile errors example of Dashboard', () => {
	it('names the kind of a tile that no widget draws', () => {
		render(<TileErrors fail={false} />)

		expect(screen.getByText('This dashboard cannot show a “forecast” tile.')).toBeInTheDocument()

		expect(screen.queryByRole('alert')).toBeNull()
	})

	it('shows the error state of a widget that throws, and Retry draws it again', () => {
		// React writes each error that a boundary catches to the console.
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

		const { rerender } = render(<TileErrors fail={false} />)

		rerender(<TileErrors fail />)

		const alert = screen.getByRole('alert')

		expect(alert).toHaveTextContent('Monthly revenue failed to render.')

		expect(consoleError).toHaveBeenCalled()

		rerender(<TileErrors fail={false} />)

		// The error state stays until Retry.
		fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))

		expect(screen.queryByRole('alert')).toBeNull()
	})
})

describe('the Error state example of Grid', () => {
	it('gives the cause and a Retry that loads the rows', async () => {
		render(<GridErrorState />)

		expect(screen.getByText("Couldn't load people")).toBeInTheDocument()

		expect(screen.getByText('The server did not answer.')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

		// The request runs: the grid is busy, and the error leaves at once.
		expect(screen.getByRole('table', { name: 'People' })).toHaveAttribute('aria-busy', 'true')

		expect(screen.queryByText("Couldn't load people")).toBeNull()

		expect(screen.queryByText('Wade Cooper')).toBeNull()

		expect(await screen.findByText('Wade Cooper', {}, { timeout: 3000 })).toBeInTheDocument()

		expect(screen.queryByText("Couldn't load people")).toBeNull()
	})
})

describe('the Load error example of Grid', () => {
	// The grid asks for a further page after the last assertion. On the fake clock,
	// the setup runs the timer of that request. On the real clock, it can fire
	// after jsdom is gone.
	it('keeps the loaded rows, and Retry loads the next page', async ({ clock }) => {
		// The grid fills a viewport that has a height. jsdom gives each box none.
		vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)

		render(<GridLoadError />)

		await clock.advance(500)

		const retry = screen.getByRole('button', { name: 'Retry' })

		expect(screen.getByText('Wade Cooper')).toBeInTheDocument()

		fireEvent.click(retry)

		await clock.advance(500)

		expect(retry).not.toBeInTheDocument()

		expect(screen.getByText('Tom Cook')).toBeInTheDocument()
	})
})
