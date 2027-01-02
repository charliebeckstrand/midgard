// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchReleaseAhead } from '../../api/catalog-api'
import { fetchSharedTracksAhead } from '../../api/shared-api'
import { SharedCollectionProvider } from '../../hooks/use-shared-id'
import { useTracksAhead } from '../../hooks/use-tracks-ahead'
import { catalogKeys } from '../../queries/catalog-queries'
import type { VinylRecord } from '../../types'
import { makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchReleaseAhead: vi.fn() }))

vi.mock('../../api/shared-api', () => ({ fetchSharedTracksAhead: vi.fn() }))

const all = ['1', '2', '3', '4'].map((id) => makeRecord({ id, releaseId: `10${id}` }))

function Page({ records = all }: { records?: VinylRecord[] }) {
	const page = useRef<HTMLDivElement>(null)

	useTracksAhead(page, records)

	return (
		<div ref={page}>
			{records.map(({ id }, index) => (
				<button key={id} type="button" data-row-index={index}>
					{id}
				</button>
			))}
		</div>
	)
}

/** Renders the page. The screen shows `inView` of the records, from the second one. */
function setup(inView: number, sharedId?: string) {
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const index = Number(this.getAttribute('data-row-index'))

		return new DOMRect(0, ((index - 1) * window.innerHeight) / (inView || 1), 100, 1)
	})

	const client = new QueryClient()

	const page = sharedId ? (
		<SharedCollectionProvider id={sharedId}>
			<Page />
		</SharedCollectionProvider>
	) : (
		<Page />
	)

	const { rerender } = render(<QueryClientProvider client={client}>{page}</QueryClientProvider>)

	/** Renders the page again with the records in the opposite order. */
	const reverse = () =>
		rerender(
			<QueryClientProvider client={client}>
				<Page records={all.toReversed()} />
			</QueryClientProvider>,
		)

	return Object.assign(client, { reverse })
}

/** The releases that the page asked for, in order. */
const asked = () => vi.mocked(fetchReleaseAhead).mock.calls.map(([id]) => id)

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
	vi.useFakeTimers()

	vi.mocked(fetchReleaseAhead).mockImplementation(async (id) => makeRelease({ id }))

	return () => vi.useRealTimers()
})

it('reads the records in view once the page is still, and keeps the answers for the viewer', async () => {
	const client = setup(2)

	expect(asked()).toEqual([])

	await pass(300)

	expect(asked()).toEqual(['102', '103'])

	expect(client.getQueryData(catalogKeys.release('102'))).toMatchObject({ id: '102' })

	// A scroll that ends at the same records reads nothing again.
	fireEvent.scroll(document)

	await pass(300)

	expect(asked()).toHaveLength(2)
})

it('reads the records that a new order puts in view', async () => {
	const { reverse } = setup(1)

	await pass(300)

	reverse()

	await pass(300)

	expect(asked()).toEqual(['102', '103'])
})

it.each([
	['the mouse', fireEvent.pointerOver],
	['the focus', fireEvent.focusIn],
])('reads the record under %s at once', async (_, reach) => {
	setup(2)

	reach(screen.getByRole('button', { name: '4' }))

	await pass(0)

	expect(asked()).toEqual(['104'])
})

it('reads two records at a time, and the record under the mouse next', async () => {
	const answers: (() => void)[] = []

	vi.mocked(fetchReleaseAhead).mockImplementation(
		(id) => new Promise((resolve) => answers.push(() => resolve(makeRelease({ id })))),
	)

	setup(3)

	await pass(300)

	expect(asked()).toEqual(['102', '103'])

	fireEvent.pointerOver(screen.getByRole('button', { name: '1' }))

	answers[0]?.()

	await pass(0)

	expect(asked()).toEqual(['102', '103', '101'])
})

it('rests when Discogs has no room, and then reads the same record', async () => {
	vi.mocked(fetchReleaseAhead).mockResolvedValue(undefined)

	const client = setup(1)

	await pass(300)

	await pass(14_999)

	expect(asked()).toEqual(['102'])

	expect(client.getQueryData(catalogKeys.release('102'))).toBeUndefined()

	await pass(1)

	expect(asked()).toEqual(['102', '102'])
})

it('goes on after a failed read, and leaves no failure for the viewer', async () => {
	vi.mocked(fetchReleaseAhead).mockRejectedValue(new Error('down'))

	const client = setup(3)

	await pass(300)

	expect(asked()).toEqual(['102', '103', '104'])

	expect(client.getQueryState(catalogKeys.release('102'))).toBeUndefined()
})

it('reads through the collection on a shared page', async () => {
	vi.mocked(fetchSharedTracksAhead).mockResolvedValue([])

	setup(1, 'c1')

	await pass(300)

	expect(fetchSharedTracksAhead).toHaveBeenCalledWith('c1', '2', expect.any(AbortSignal))

	expect(asked()).toEqual([])
})
