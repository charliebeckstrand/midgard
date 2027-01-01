// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import { RecordFinderProvider, StartFinder } from '../../components/record-finder'
import { SharedCollectionProvider } from '../../hooks/use-shared-id'

/** Each page can load its panels when its connection comes back. */
const { owner, shared } = vi.hoisted(() => ({
	owner: vi.fn(),
	shared: vi.fn(),
}))

vi.mock('../../components/record-finder/finder-panels', owner)
vi.mock('../../components/record-finder/shared-panels', shared)

const panels = { FinderPanels: ({ view }: { view: string | null }) => view }

const finder = (
	<QueryClientProvider client={new QueryClient()}>
		<RecordFinderProvider>
			<StartFinder />
		</RecordFinderProvider>
	</QueryClientProvider>
)

it('keeps a preload failure quiet, reports a failure to open the scanner and retries on the next press', async ({
	signal,
}) => {
	vi.stubGlobal('requestIdleCallback', vi.fn())

	owner.mockRejectedValue(new Error('No connection.'))

	render(<UIProvider>{finder}</UIProvider>)

	const scan = screen.getByRole('button', { name: 'Scan' })

	fireEvent.pointerEnter(scan)

	await waitFor(() => expect(owner).toHaveBeenCalledOnce())

	expect(screen.queryByText("Couldn't open the scanner.")).toBeNull()

	fireEvent.click(scan)

	expect(await screen.findByText("Couldn't open the scanner.")).toBeInTheDocument()

	signal.throwIfAborted()

	owner.mockResolvedValue(panels)

	fireEvent.click(scan)

	expect(await screen.findByText('scan')).toBeInTheDocument()
})

it('reports a failed search on a shared page and retries with the shortcut', async ({ signal }) => {
	vi.stubGlobal('requestIdleCallback', vi.fn())

	shared.mockRejectedValue(new Error('No connection.'))

	render(
		<UIProvider>
			<SharedCollectionProvider id="c1">{finder}</SharedCollectionProvider>
		</UIProvider>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Search' }))

	expect(await screen.findByText("Couldn't open search.")).toBeInTheDocument()

	signal.throwIfAborted()

	shared.mockResolvedValue(panels)

	fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

	expect(await screen.findByText('search')).toBeInTheDocument()
})
