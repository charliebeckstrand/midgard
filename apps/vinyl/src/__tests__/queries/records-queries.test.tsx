// @vitest-environment jsdom
import { useQueryClient } from '@tanstack/react-query'
import { act, render, waitFor } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { createRecord, fetchRecords, removeRecords } from '../../api/records-api'
import {
	recordKeys,
	useAddRecord,
	useHeldRecords,
	useRecords,
	useRemoveRecords,
} from '../../queries/records-queries'
import { makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	createRecord: vi.fn(),
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
}))

const { tracks: _tracks, ...old } = makeRecord({ id: 'old' })

const added = makeRecord({ id: 'new' })

beforeEach(() => {
	vi.mocked(createRecord).mockReset().mockResolvedValue(added)

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchRecords).mockReset()
})

/** The collection and the search on one page, which `leave` closes and `visit` opens again. */
function setup() {
	const initial = seed([old])

	let page: ReturnType<typeof read>

	function read() {
		return {
			client: useQueryClient(),
			records: useRecords(initial).data,
			held: useHeldRecords(),
			add: useAddRecord().mutateAsync,
			remove: useRemoveRecords().mutateAsync,
		}
	}

	function Page() {
		page = read()

		return null
	}

	const { rerender } = render(<AppProviders>{<Page />}</AppProviders>)

	return {
		read: () => page,
		ids: () => page.records.map(({ id }) => id),
		leave: () => rerender(<AppProviders>{null}</AppProviders>),
		visit: () => rerender(<AppProviders>{<Page />}</AppProviders>),
	}
}

it('puts a new record first in the list with no tracks, and keeps its tracks for the drawer', async () => {
	const { read } = setup()

	await act(() => read().add(makeRelease()))

	const { tracks: _, ...listed } = added

	await waitFor(() => expect(read().records).toEqual([listed, old]))

	expect(read().client.getQueryData(recordKeys.one('new'))).toEqual(added)

	expect(fetchRecords).not.toHaveBeenCalled()
})

it('gives the held records to a component outside the collection', async () => {
	const { read } = setup()

	await waitFor(() => expect(read().held).toEqual([old]))

	await act(() => read().remove(['old']))

	await waitFor(() => expect(read().held).toEqual([]))
})

it('keeps an added record for a visit after Back', async () => {
	const { read, ids, leave, visit } = setup()

	const { client } = read()

	await act(() => read().add(makeRelease()))

	leave()

	await waitFor(() =>
		expect(client.getQueryCache().find({ queryKey: recordKeys.list })).toBeUndefined(),
	)

	visit()

	expect(ids()).toEqual(['new', 'old'])
})
