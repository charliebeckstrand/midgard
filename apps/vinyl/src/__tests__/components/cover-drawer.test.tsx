// @vitest-environment jsdom
import type { QueryKey } from '@tanstack/react-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import type { PhotoUploads } from 'shared/photos'
import { AppProviders } from 'shared/providers'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchCoveredPressings, fetchRelease } from '../../api/catalog-api'
import { fetchRecord, saveRecord } from '../../api/records-api'
import { CoverDrawer } from '../../components/cover-drawer'
import { catalogKeys } from '../../queries/catalog-queries'
import type { FullRecord, Release } from '../../types'
import { recordDraft } from '../../utilities/record-draft'
import { makePressing, makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({
	fetchCoveredPressings: vi.fn(),
	fetchRelease: vi.fn(),
}))

vi.mock('../../api/records-api', () => ({ fetchRecord: vi.fn(), saveRecord: vi.fn() }))

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const upload = vi.hoisted(() => vi.fn<PhotoUploads['upload']>())

vi.mock('shared/photos', async (original) => ({
	...(await original<typeof import('shared/photos')>()),
	usePhotoUploads: () => ({ progress: new Map(), upload }),
}))

/** The pressing on record, which the list calls `united`. */
const onRecord = { country: 'US', releasedOn: '2008-01-01' }

const record = makeRecord({ ...onRecord, cover: { kind: 'release', id: 'united' } })

const japan = makePressing({
	id: 'japan',
	country: 'JP',
	releasedOn: '2007-12-26',
})

const german = makePressing({
	id: 'german',
	country: 'DE',
	releasedOn: '2007-12-03',
})

const scrollIntoView = vi.fn()

beforeEach(() => {
	// jsdom has no `scrollIntoView`.
	Element.prototype.scrollIntoView = scrollIntoView.mockReset()

	upload.mockReset().mockResolvedValue(['users/u1/cover.jpg'])

	vi.mocked(fetchCoveredPressings).mockReset().mockResolvedValue([japan, makePressing(), german])

	vi.mocked(fetchRelease)
		.mockReset()
		.mockResolvedValue(makeRelease({ cover: { kind: 'release', id: 'united' } }))

	vi.mocked(fetchRecord).mockReset()

	vi.mocked(saveRecord).mockReset()
})

function setup(shown: FullRecord = record) {
	vi.mocked(fetchRecord).mockResolvedValue(shown)

	vi.mocked(saveRecord).mockResolvedValue(shown)

	const onClose = vi.fn()

	const client = new QueryClient()

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<CoverDrawer record={shown} onClose={onClose} />
			</UIProvider>
		</QueryClientProvider>,
	)

	return { client, onClose, drawer: within(screen.getByRole('dialog', { name: 'Choose cover' })) }
}

/** Waits until the query of `key` has data, and the drawer shows it. TanStack Query tells React in a timer. */
async function settle(client: QueryClient, key: QueryKey) {
	await waitFor(() => expect(client.getQueryData(key)).toBeDefined())

	await act(() => new Promise((resolve) => setTimeout(resolve)))
}

/** The text of each cover, in the order of the drawer. */
const coverTexts = (drawer: ReturnType<typeof setup>['drawer']) =>
	drawer
		.getAllByRole('button')
		.filter((button) => button.ariaPressed !== null)
		.map((button) => button.textContent)

it('leads back to the record from the title', () => {
	const { drawer, onClose } = setup()

	const album = drawer.getByRole('link', { name: 'In Rainbows' })

	expect(album).toHaveAttribute('href', '/?record=r1')

	fireEvent.click(album)

	expect(onClose).toHaveBeenCalledOnce()
})

it('marks the cover on record in its place, and shows it', async () => {
	vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja-JP')

	const { drawer } = setup()

	await drawer.findByRole('button', { name: /Japan/ })

	expect(coverTexts(drawer)).toEqual(['Japan2007', 'Germany2007', 'United States2008'])

	const chosen = drawer.getAllByRole('button', { pressed: true })

	expect(chosen.map((button) => button.textContent)).toEqual(['United States2008'])

	expect(scrollIntoView.mock.instances).toEqual(chosen)
})

it('shows the covers of the country of the reader before the others', async () => {
	const { drawer } = setup()

	await drawer.findByRole('button', { name: /Japan/ })

	expect(coverTexts(drawer)).toEqual(['United States2008', 'Germany2007', 'Japan2007'])
})

it('gives the cover of the pressing back after the user chose another', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([japan, german])

	const { drawer } = setup(makeRecord({ ...onRecord, cover: { kind: 'release', id: 'japan' } }))

	await waitFor(() =>
		expect(coverTexts(drawer)).toEqual(['Germany2007', 'Japan2007', 'United States2008']),
	)
})

it('offers the cover of the album to a record with no cover', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([])

	vi.mocked(fetchRelease).mockResolvedValue(
		makeRelease({ cover: { kind: 'release-group', id: 'in-rainbows' } }),
	)

	const { drawer, onClose } = setup(makeRecord())

	fireEvent.click(await drawer.findByRole('button', { name: 'Album' }))

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith('r1', {
		...recordDraft(makeRecord()),
		cover: { kind: 'release-group', id: 'in-rainbows' },
	})
})

it('keeps the mark on the cover that the user chose while the drawer closes', async () => {
	const { drawer, onClose } = setup()

	fireEvent.click(await drawer.findByRole('button', { name: /Japan/ }))

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(drawer.getByRole('button', { pressed: true })).toHaveTextContent('Japan')
})

it('saves the cover that the user presses, and closes', async () => {
	const { drawer, onClose } = setup()

	fireEvent.click(await drawer.findByRole('button', { name: /Japan/ }))

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith('r1', {
		...recordDraft(record),
		cover: { kind: 'release', id: 'japan' },
	})
})

/** The tile of the upload, apart from the hidden input of the same name. It comes with the covers. */
const findUploadTile = (drawer: ReturnType<typeof setup>['drawer']) =>
	drawer.findByRole<HTMLButtonElement>('button', { name: 'Upload cover' })

it('uploads a picture of the user, and saves it as the cover', async () => {
	const { drawer, onClose } = setup()

	const file = new File(['x'], 'sleeve.jpg', { type: 'image/jpeg' })

	await findUploadTile(drawer)

	await act(async () =>
		fireEvent.change(drawer.getByLabelText('Upload cover', { selector: 'input' }), {
			target: { files: [file] },
		}),
	)

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(upload).toHaveBeenCalledExactlyOnceWith([{ key: 'cover', file }])

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith('r1', {
		...recordDraft(record),
		cover: { kind: 'photo', key: 'users/u1/cover.jpg' },
	})
})

it('drops a picture on the upload tile, and takes no other choice while it uploads', async () => {
	const { drawer } = setup()

	upload.mockReturnValue(new Promise(() => {}))

	const german = await drawer.findByRole('button', { name: /Germany/ })

	const tile = await findUploadTile(drawer)

	const file = new File(['x'], 'sleeve.png', { type: 'image/png' })

	fireEvent.drop(tile, { dataTransfer: { files: [file] } })

	expect(
		(await drawer.findByText('Uploading')).closest('[data-slot="loading-grid"]'),
	).not.toBeNull()

	expect(upload).toHaveBeenCalledExactlyOnceWith([{ key: 'cover', file }])

	// The native attribute would take the focus away.
	expect(tile).toBeEnabled()

	expect(tile).toHaveAttribute('aria-disabled', 'true')

	fireEvent.click(german)

	expect(fetchRecord).not.toHaveBeenCalled()
})

it('opens the picker from the text of the upload tile', async () => {
	const { drawer } = setup()

	await findUploadTile(drawer)

	expect(drawer.getByText('Upload cover').closest('label')?.control).toHaveAttribute('type', 'file')
})

it.each([
	['a type that is no picture', 'text/plain', 1, 'Use a JPEG, PNG, or WebP image.'],
	['a file past the limit', 'image/png', 15 * 1024 * 1024 + 1, 'Use an image of 15 MB or less.'],
])('refuses %s, and tells what it takes', async (_, type, size, text) => {
	const { drawer } = setup()

	const file = new File(['x'], 'sleeve', { type })

	Object.defineProperty(file, 'size', { value: size })

	fireEvent.drop(await findUploadTile(drawer), { dataTransfer: { files: [file] } })

	expect(await screen.findByText(text)).toBeInTheDocument()

	expect(upload).not.toHaveBeenCalled()
})

it('names a pressing with no country and no year', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([
		makePressing({ id: 'plain', country: undefined, releasedOn: undefined }),
	])

	const { drawer } = setup()

	expect(await drawer.findByRole('button', { name: 'Unknown pressing' })).toBeInTheDocument()
})

it('puts the pressing on record that the list does not hold in its place', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([japan, german])

	const { drawer } = setup(
		makeRecord({
			cover: { kind: 'release', id: 'united' },
			country: 'JP',
			releasedOn: '2007-12-05',
		}),
	)

	await drawer.findByRole('button', { name: /Germany/ })

	expect(coverTexts(drawer)).toEqual(['Germany2007', 'Japan2007', 'Japan2007'])

	expect(drawer.getAllByRole('button', { name: /Japan/ })[0]).toHaveAttribute(
		'aria-pressed',
		'true',
	)
})

it('shows the cover on record only once its place is known', async () => {
	const { drawer } = setup()

	expect(drawer.getByText('Loading covers').closest('[data-slot="loading-grid"]')).not.toBeNull()

	expect(coverTexts(drawer)).toEqual([])

	expect(await drawer.findByRole('button', { pressed: true })).toBeInTheDocument()
})

it('names the cover on record that the list does not hold', async () => {
	const { drawer } = setup(makeRecord({ cover: { kind: 'release', id: 'old' } }))

	expect(
		await drawer.findByRole('button', { name: 'Current cover', pressed: true }),
	).toBeInTheDocument()
})

it('takes only a picture of the user for a record that the catalog does not hold', () => {
	const { drawer } = setup(makeRecord({ releaseId: undefined, releaseGroupId: undefined }))

	expect(drawer.getByRole('button', { name: 'Upload cover' })).toBeInTheDocument()

	expect(drawer.queryByText('Loading covers')).toBeNull()

	expect(fetchCoveredPressings).not.toHaveBeenCalled()
})

it('tells that the album has no cover', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([])

	vi.mocked(fetchRelease).mockResolvedValue(makeRelease())

	const { drawer } = setup(makeRecord())

	expect(drawer.getByText('Loading covers')).toBeInTheDocument()

	expect(await drawer.findByText('No covers for this album.')).toBeInTheDocument()
})

it('waits for a busy catalog, and then shows the cover on record in its place', async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true })

	vi.mocked(fetchCoveredPressings).mockRejectedValueOnce(new RequestError('Busy', 503))

	const { drawer } = setup()

	expect(await drawer.findByText('MusicBrainz is busy. Trying again.')).toHaveAttribute(
		'role',
		'status',
	)

	expect(coverTexts(drawer)).toEqual([])

	await act(() => vi.advanceTimersByTimeAsync(2000))

	expect(coverTexts(drawer)).toEqual(['United States2008', 'Germany2007', 'Japan2007'])

	expect(scrollIntoView.mock.instances).toEqual(drawer.getAllByRole('button', { pressed: true }))
})

it('keeps the cover on record when the others did not load', async () => {
	vi.mocked(fetchCoveredPressings).mockRejectedValue(new RequestError('Not found', 404))

	const { drawer } = setup()

	expect(await drawer.findByText("Couldn't load every cover.")).toBeInTheDocument()

	expect(coverTexts(drawer)).toEqual(['United States2008'])
})

it('tells that the covers did not load', async () => {
	vi.mocked(fetchCoveredPressings).mockRejectedValue(new RequestError('Not found', 404))

	vi.mocked(fetchRelease).mockRejectedValue(new RequestError('Not found', 404))

	const { drawer } = setup(makeRecord())

	expect(await drawer.findByText("Couldn't load the covers.")).toBeInTheDocument()
})

it('tells that the cover of the pressing did not load, beside those that did', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([japan])

	vi.mocked(fetchRelease).mockRejectedValue(new RequestError('Not found', 404))

	const { drawer } = setup(makeRecord())

	expect(await drawer.findByText("Couldn't load every cover.")).toBeInTheDocument()

	expect(coverTexts(drawer)).toEqual(['Japan2007'])
})

it('puts the upload after the last cover, once each cover is there', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([japan])

	let answer: (release: Release) => void = () => {}

	vi.mocked(fetchRelease).mockReturnValue(
		new Promise((resolve) => {
			answer = resolve
		}),
	)

	const { drawer } = setup(makeRecord(onRecord))

	const cover = await drawer.findByRole('button', { name: /Japan/ })

	expect(drawer.queryByRole('button', { name: 'Upload cover' })).toBeNull()

	answer(makeRelease({ cover: { kind: 'release', id: 'united' } }))

	const tile = await findUploadTile(drawer)

	const own = drawer.getByRole('button', { name: /United States/ })

	expect(cover.compareDocumentPosition(own)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

	expect(own.compareDocumentPosition(tile)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
})

it('waits for the cover of the pressing before it tells that there is none', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([])

	vi.mocked(fetchRelease).mockReturnValue(new Promise(() => {}))

	const { client, drawer } = setup(makeRecord())

	await settle(client, catalogKeys.covers('in-rainbows'))

	expect(drawer.getByText('Loading covers')).toBeInTheDocument()

	expect(drawer.queryByText('No covers for this album.')).toBeNull()
})

it('reads the pressing only when the list does not hold its cover', async () => {
	const { drawer } = setup(makeRecord())

	await drawer.findByRole('button', { name: /United States/ })

	expect(drawer.queryByText('Loading covers')).toBeNull()

	expect(fetchRelease).not.toHaveBeenCalled()
})

it('takes one choice at a time, and stays open when its save fails', async () => {
	const { drawer, onClose } = setup()

	let refuse = (_reason: Error) => {}

	vi.mocked(saveRecord).mockReturnValue(
		new Promise((_resolve, reject) => {
			refuse = reject
		}),
	)

	const japanese = await drawer.findByRole('button', { name: /Japan/ })

	fireEvent.click(japanese)

	await waitFor(() => expect(japanese).toHaveAttribute('aria-disabled', 'true'))

	// The native attribute would take the focus away.
	expect(japanese).toBeEnabled()

	fireEvent.click(drawer.getByRole('button', { name: /Germany/ }))

	refuse(new Error('Verify your email first.'))

	await waitFor(() => expect(japanese).toHaveAttribute('aria-disabled', 'false'))

	expect(saveRecord).toHaveBeenCalledOnce()

	expect(japanese).toHaveAttribute('aria-pressed', 'false')

	expect(onClose).not.toHaveBeenCalled()
})

it('tells the error of a save one time', async () => {
	vi.mocked(fetchRecord).mockResolvedValue(record)

	vi.mocked(saveRecord).mockRejectedValue(new Error('Verify your email first.'))

	// The client of the app shows the error of a mutation in a toast.
	render(
		<AppProviders>
			<CoverDrawer record={record} onClose={vi.fn()} />
		</AppProviders>,
	)

	fireEvent.click(await screen.findByRole('button', { name: /Japan/ }))

	expect(await screen.findByText('Verify your email first.')).toBeInTheDocument()

	expect(screen.getAllByText('Something went wrong')).toHaveLength(1)
})
