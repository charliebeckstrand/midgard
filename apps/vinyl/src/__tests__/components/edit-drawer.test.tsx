// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { PhotoUploads } from 'shared/photos'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchRecord, saveRecord } from '../../api/records-api'
import { EditDrawer } from '../../components/edit-drawer'
import type { FullRecord } from '../../types'
import { recordDraft } from '../../utilities/record-draft'
import { makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({ fetchRecord: vi.fn(), saveRecord: vi.fn() }))

const upload = vi.hoisted(() => vi.fn<PhotoUploads['upload']>())

vi.mock('shared/photos', async (original) => ({
	...(await original<typeof import('shared/photos')>()),
	usePhotoUploads: () => ({ progress: new Map(), upload }),
}))

const scrollIntoView = vi.fn()

const record = makeRecord({
	color: 'Red',
	mediaCondition: 'VG+',
	releasedOn: '2007-10-10',
	price: { amount: 18, currency: 'EUR' },
	rating: 4,
	store: 'Amoeba',
})

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()

	// jsdom has no `scrollIntoView`.
	Element.prototype.scrollIntoView = scrollIntoView

	scrollIntoView.mockReset()

	upload.mockReset().mockResolvedValue(['photo'])

	vi.mocked(fetchRecord).mockReset().mockResolvedValue(record)

	vi.mocked(saveRecord).mockReset().mockResolvedValue(record)
})

function setup(shown: FullRecord = record) {
	const onClose = vi.fn()

	render(
		<QueryClientProvider client={new QueryClient()}>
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
	const { drawer } = setup(makeRecord({ cover: { kind: 'release', id: 'united' } }))

	expect(drawer.getByText('In Rainbows')).toBeInTheDocument()

	expect(drawer.getByText('Radiohead')).toBeInTheDocument()

	expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
		'src',
		expect.stringMatching(/\/covers\/release\/united\/250$/),
	)
})

it('starts with the copy of the user open, and the album closed', () => {
	const { drawer } = setup()

	expect(drawer.getByRole('button', { name: 'Your copy', expanded: true })).toBeInTheDocument()

	expect(drawer.getByRole('button', { name: 'Album', expanded: false })).toBeInTheDocument()

	expect(drawer.queryByRole('textbox', { name: 'Title' })).toBeNull()
})

it('takes no text that is too long for Mimir', () => {
	const { drawer } = setup()

	fireEvent.click(drawer.getByRole('button', { name: 'Album' }))

	for (const name of [
		'Store',
		'Your notes',
		'Title',
		'Artist',
		'Color',
		'Label',
		'Number',
		'Barcode',
		'Note',
	]) {
		expect(drawer.getByRole('textbox', { name })).toHaveAttribute('maxlength', '2000')
	}
})

it('saves the changed fields, and keeps each other field of the record', async () => {
	const { onClose, drawer } = setup()

	fill(drawer.getByRole('textbox', { name: 'Store' }), '')

	fireEvent.click(drawer.getByRole('button', { name: 'Album' }))

	fill(drawer.getByRole('textbox', { name: 'Color' }), 'Clear with red splatter')

	await save()

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith('r1', {
		...recordDraft(record),
		color: 'Clear with red splatter',
		store: undefined,
		photos: ['photo'],
	})
})

it('opens the closed section that holds a refused field', async () => {
	const { drawer } = setup()

	fireEvent.click(drawer.getByRole('button', { name: 'Album' }))

	fill(drawer.getByRole('textbox', { name: 'Year' }), '19')

	fireEvent.click(drawer.getByRole('button', { name: 'Album' }))

	await waitFor(() => expect(drawer.queryByRole('textbox', { name: 'Year' })).toBeNull())

	await save()

	expect(drawer.getByRole('textbox', { name: 'Year' })).toHaveFocus()

	expect(drawer.getByText('Enter a year, such as 1977.')).toBeInTheDocument()

	await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())

	expect(scrollIntoView.mock.contexts).toEqual([drawer.getByRole('textbox', { name: 'Year' })])

	expect(saveRecord).not.toHaveBeenCalled()
})

it('opens only the section of a date that the form cannot read', async () => {
	const { drawer } = setup()

	const purchased = drawer.getByRole('textbox', { name: 'Purchased' })

	act(() => purchased.focus())

	fill(purchased, '06/')

	// The end of the entry refuses the text.
	act(() => purchased.blur())

	fireEvent.click(drawer.getByRole('button', { name: 'Your copy' }))

	await waitFor(() => expect(drawer.queryByRole('textbox', { name: 'Purchased' })).toBeNull())

	await save()

	expect(drawer.getByRole('textbox', { name: 'Purchased' })).toHaveFocus()

	expect(drawer.getByRole('button', { name: 'Album', expanded: false })).toBeInTheDocument()

	expect(saveRecord).not.toHaveBeenCalled()
})

it('keeps the entry and shows the error of a save that fails', async () => {
	vi.mocked(saveRecord).mockRejectedValue(new Error('Verify your email first.'))

	const { onClose, drawer } = setup()

	fill(drawer.getByRole('textbox', { name: 'Store' }), 'Rough Trade')

	await save()

	expect(await drawer.findByText('Verify your email first.')).toBeInTheDocument()

	expect(drawer.getByRole('textbox', { name: 'Store' })).toHaveValue('Rough Trade')

	expect(onClose).not.toHaveBeenCalled()
})
