// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { saveRecord } from '../../api/records-api'
import { EditDrawer } from '../../components/edit-drawer'
import { recordKeys } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { makeCover, makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({ saveRecord: vi.fn() }))

const record = makeRecord({
	color: 'Red',
	mediaCondition: 'VG+',
	releasedOn: '2007-10-10',
	rating: 4,
	notes: 'A gift',
})

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()

	vi.mocked(saveRecord).mockReset().mockResolvedValue()
})

function setup(shown: VinylRecord = record) {
	const onClose = vi.fn()

	const client = new QueryClient()

	client.setQueryData(recordKeys.list, [shown])

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<EditDrawer record={shown} onClose={onClose} />
			</UIProvider>
		</QueryClientProvider>,
	)

	return { onClose, drawer: within(screen.getByRole('dialog', { name: 'Edit record' })) }
}

const fill = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })

const save = () =>
	act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' })))

it('names the record beside its cover', () => {
	const { drawer } = setup(makeRecord({ cover: makeCover('united') }))

	expect(drawer.getByText('In Rainbows')).toBeInTheDocument()

	expect(drawer.getByText('Radiohead')).toBeInTheDocument()

	expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
		'src',
		makeCover('united').thumbnail,
	)
})

it('shows the fields of the copy at once, and none of the album', () => {
	setup()

	const labels = [...screen.getByRole('dialog').querySelectorAll('label')]

	expect(labels.map(({ textContent }) => textContent)).toEqual([
		'Record condition',
		'Sleeve condition',
		'Your notes',
	])
})

it('clears a condition only while Discogs has none, because its API cannot empty one', () => {
	const { drawer } = setup()

	expect(drawer.queryByRole('button', { name: 'Clear selection' })).toBeNull()

	fireEvent.click(drawer.getByRole('combobox', { name: 'Sleeve condition' }))

	fireEvent.click(screen.getByText('Mint'))

	expect(screen.getByRole('button', { name: 'Clear selection', hidden: true })).toBeInTheDocument()
})

it('saves only the changed fields', async () => {
	const { onClose, drawer } = setup()

	fill(drawer.getByRole('textbox', { name: 'Your notes' }), 'Signed')

	await save()

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(record, { notes: 'Signed' })
})

it('keeps the entry and shows the error of a save that fails', async () => {
	vi.mocked(saveRecord).mockRejectedValue(new Error('Verify your email first.'))

	const { onClose, drawer } = setup()

	fill(drawer.getByRole('textbox', { name: 'Your notes' }), 'Signed')

	await save()

	expect(await drawer.findByText('Verify your email first.')).toBeInTheDocument()

	expect(drawer.getByRole('textbox', { name: 'Your notes' })).toHaveValue('Signed')

	expect(onClose).not.toHaveBeenCalled()
})
