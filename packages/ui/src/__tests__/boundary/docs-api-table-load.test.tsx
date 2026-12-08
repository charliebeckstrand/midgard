import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiTable } from '../../docs/kit/api-table.tsx'
import type { BarrelApi } from '../../docs/plugin/api.ts'
import { FailBoundary } from '../helpers/fail-boundary.tsx'
import { tick } from '../helpers/frames.ts'

// An entry of the API reference is in a chunk of its own. When the hash names
// an entry, the table opens it, and a failed load of the chunk goes to the
// error boundary. A hash that names an inherited key of the API data, such as
// `constructor`, names no entry, so the table does not open it.
//
// The mock of the entry module makes its load fail. The `unit` project bars
// a mock of its own in a file (see `test-isolation-boundary.test.ts`), so this
// suite sits in `boundary/`, which the `integration` project runs on forks.

vi.mock('../../docs/kit/api-entry.tsx', () => {
	throw new Error('the chunk of the entry did not load')
})

const THING: BarrelApi = {
	Thing: {
		name: 'Thing',
		props: [{ name: 'size', type: 'string', description: 'The size.' }],
		events: [],
	},
}

function renderTable(path: string) {
	render(
		<FailBoundary>
			<MemoryRouter initialEntries={[path]}>
				<ApiTable api={THING} />
			</MemoryRouter>
		</FailBoundary>,
	)
}

describe('a failed load of the API entry', () => {
	it('gives the failure to the error boundary when the hash names an entry', async () => {
		// React writes the caught error to the console.
		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderTable('/thing#api-Thing-size')

		expect(await screen.findByText('Failed')).toBeTruthy()
	})

	it('opens no entry when the hash names an inherited key of the API data', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderTable('/thing#api-constructor')

		// Wait for the failed load, and then one task, so that a load that the
		// hash starts gives its failure to the boundary.
		await act(async () => {
			await import('../../docs/kit/api-entry.tsx').catch(() => {})

			await tick()
		})

		expect(screen.queryByText('Failed')).toBeNull()

		expect(screen.getByRole('button', { name: '<Thing />' })).toBeInTheDocument()
	})
})
