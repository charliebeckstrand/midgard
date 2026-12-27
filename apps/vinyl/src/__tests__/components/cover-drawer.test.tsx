// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { PhotoUploads } from 'shared/photos'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchCoveredPressings } from '../../api/catalog-api'
import { fetchRecord, saveRecord } from '../../api/records-api'
import { CoverDrawer } from '../../components/cover-drawer'
import type { FullRecord } from '../../types'
import { recordDraft } from '../../utilities/record-draft'
import { makePressing, makeRecord } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchCoveredPressings: vi.fn() }))

vi.mock('../../api/records-api', () => ({ fetchRecord: vi.fn(), saveRecord: vi.fn() }))

const upload = vi.hoisted(() => vi.fn<PhotoUploads['upload']>())

vi.mock('shared/photos', async (original) => ({
	...(await original<typeof import('shared/photos')>()),
	usePhotoUploads: () => ({ progress: new Map(), upload }),
}))

const record = makeRecord({ cover: { kind: 'release', id: 'united' } })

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

beforeEach(() => {
	upload.mockReset().mockResolvedValue(['users/u1/cover.jpg'])

	vi.mocked(fetchCoveredPressings).mockReset().mockResolvedValue([japan, makePressing(), german])

	vi.mocked(fetchRecord).mockReset()

	vi.mocked(saveRecord).mockReset()
})

function setup(shown: FullRecord = record) {
	vi.mocked(fetchRecord).mockResolvedValue(shown)

	vi.mocked(saveRecord).mockResolvedValue(shown)

	const onClose = vi.fn()

	render(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<CoverDrawer record={shown} onClose={onClose} />
			</UIProvider>
		</QueryClientProvider>,
	)

	return { onClose, drawer: within(screen.getByRole('dialog', { name: 'Choose cover' })) }
}

it('shows the cover of the pressing first, then those of the others with their country and year', async () => {
	const { drawer } = setup()

	await drawer.findByRole('button', { name: /Japan/ })

	const covers = drawer.getAllByRole('button').filter((button) => button.ariaPressed !== null)

	expect(covers.map((cover) => cover.textContent)).toEqual([
		'This pressing',
		'Germany2007',
		'Japan2007',
	])

	expect(covers.map((cover) => cover.ariaPressed)).toEqual(['true', 'false', 'false'])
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

it('uploads a picture of the user, and saves it as the cover', async () => {
	const { drawer, onClose } = setup()

	const file = new File(['x'], 'sleeve.jpg', { type: 'image/jpeg' })

	await act(async () =>
		fireEvent.change(drawer.getByLabelText('Use your own picture', { selector: 'input' }), {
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

it('removes the cover', async () => {
	const { drawer, onClose } = setup()

	fireEvent.click(drawer.getByRole('button', { name: 'No cover' }))

	await waitFor(() => expect(onClose).toHaveBeenCalledOnce())

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith('r1', {
		...recordDraft(record),
		cover: undefined,
	})
})

it('keeps the cover of the album in the choice', async () => {
	const { drawer } = setup(
		makeRecord({ cover: { kind: 'release-group', id: 'in-rainbows' }, releaseId: undefined }),
	)

	expect(await drawer.findByRole('button', { name: 'Current cover', pressed: true })).toBeVisible()
})

it('takes only a picture of the user for a record that the catalog does not hold', () => {
	const { drawer } = setup(makeRecord({ releaseId: undefined, releaseGroupId: undefined }))

	expect(drawer.getByRole('button', { name: 'Use your own picture' })).toBeInTheDocument()

	expect(drawer.queryByRole('button', { name: 'No cover' })).toBeNull()

	expect(drawer.queryByText('Loading covers')).toBeNull()

	expect(fetchCoveredPressings).not.toHaveBeenCalled()
})

it('tells that the album has no cover', async () => {
	vi.mocked(fetchCoveredPressings).mockResolvedValue([])

	const { drawer } = setup(makeRecord())

	expect(await drawer.findByText('No covers for this album.')).toBeInTheDocument()
})

it('stays open when a save fails', async () => {
	const { drawer, onClose } = setup()

	vi.mocked(saveRecord).mockRejectedValue(new Error('Verify your email first.'))

	const japanese = await drawer.findByRole('button', { name: /Japan/ })

	fireEvent.click(japanese)

	await waitFor(() => expect(saveRecord).toHaveBeenCalled())

	await waitFor(() => expect(japanese).toBeEnabled())

	expect(japanese).toHaveAttribute('aria-pressed', 'false')

	expect(onClose).not.toHaveBeenCalled()
})
