// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { saveRecord } from '../../api/records-api'
import { EditDialog } from '../../components/edit-dialog'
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
				<EditDialog record={shown} onClose={onClose} />
			</UIProvider>
		</QueryClientProvider>,
	)

	return { onClose, dialog: within(screen.getByRole('dialog', { name: 'Edit In Rainbows' })) }
}

const fill = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })

const save = () =>
	act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' })))

it('has the record as its title, with no cover', () => {
	const { dialog } = setup(makeRecord({ cover: makeCover('united') }))

	expect(dialog.getByRole('heading', { name: 'Edit In Rainbows' })).toBeInTheDocument()

	expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Radiohead')

	expect(screen.getByRole('dialog').querySelector('img')).toBeNull()
})

it('shows the rating and the fields of the copy at once, and none of the album', () => {
	setup()

	const labels = [...screen.getByRole('dialog').querySelectorAll('[data-slot=label]')]

	expect(labels.map(({ textContent }) => textContent)).toEqual([
		'Rating',
		'Record condition',
		'Sleeve condition',
		'Your notes',
	])
})

it('clears a condition only while Discogs has none, because its API cannot empty one', () => {
	const { dialog } = setup()

	expect(dialog.queryByRole('button', { name: 'Clear selection' })).toBeNull()

	fireEvent.click(dialog.getByRole('combobox', { name: 'Sleeve condition' }))

	fireEvent.click(screen.getByText('Mint'))

	expect(screen.getByRole('button', { name: 'Clear selection', hidden: true })).toBeInTheDocument()
})

it('saves only the changed fields', async () => {
	const { onClose, dialog } = setup()

	fill(dialog.getByRole('textbox', { name: 'Your notes' }), 'Signed')

	await save()

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(record, { notes: 'Signed' })
})

it.each([
	{ press: /^2 /, rating: 2 },
	// A press on the present score clears it, and Discogs takes 0 for none.
	{ press: /^4 /, rating: 0 },
])('saves a rating of $rating', async ({ press, rating }) => {
	const { dialog } = setup()

	const stars = within(dialog.getByRole('radiogroup', { name: 'Rating' }))

	expect(stars.getByRole('radio', { checked: true })).toHaveAccessibleName(/^4 /)

	fireEvent.click(stars.getByRole('radio', { name: press }))

	await save()

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(record, { rating })
})

it('keeps the entry and shows the error of a save that fails', async () => {
	vi.mocked(saveRecord).mockRejectedValue(new Error('Verify your email first.'))

	const { onClose, dialog } = setup()

	fill(dialog.getByRole('textbox', { name: 'Your notes' }), 'Signed')

	await save()

	expect(await dialog.findByText('Verify your email first.')).toBeInTheDocument()

	expect(dialog.getByRole('textbox', { name: 'Your notes' })).toHaveValue('Signed')

	expect(onClose).not.toHaveBeenCalled()
})
