// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlbum, fetchRelease } from '../../api/catalog-api'
import { ReleaseDrawer } from '../../components/release-drawer'
import type { Album } from '../../types'
import { makeAlbum, makePressing, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchAlbum: vi.fn(), fetchRelease: vi.fn() }))

const british = makePressing({ id: 'xl', country: 'GB', releasedOn: '2007', label: 'XL' })

beforeEach(() => {
	vi.mocked(fetchRelease)
		.mockReset()
		.mockImplementation(async (id) => makeRelease({ id }))

	vi.mocked(fetchAlbum)
		.mockReset()
		.mockResolvedValue(makeAlbum({ pressings: [british, makePressing()] }))
})

function setup(album: Album = makeAlbum()) {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<ReleaseDrawer picked={{ album, scanned: false }} onClose={() => {}} />
			</UIProvider>
		</QueryClientProvider>,
	)
}

it('shows the pressing from the country of the reader first', async () => {
	setup(makeAlbum({ pressings: [british, makePressing()] }))

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent(
		'2008 · United States · TBD Records',
	)

	expect(await screen.findByText('Alternative rock, art rock')).toBeInTheDocument()

	expect(screen.getByText('TBD0001')).toBeInTheDocument()
})

it('takes the most likely country for a language that names none', () => {
	vi.spyOn(navigator, 'language', 'get').mockReturnValue('en')

	setup(makeAlbum({ pressings: [makePressing({ id: 'xx', country: undefined }), makePressing()] }))

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent('United States')
})

it('keeps a pressing that the full list leaves out', async () => {
	vi.mocked(fetchAlbum).mockResolvedValue(makeAlbum({ pressings: [makePressing()] }))

	setup(makeAlbum({ pressings: [british] }))

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	fireEvent.click(field)

	expect(await screen.findByText('2008 · United States')).toBeInTheDocument()

	expect(field).toHaveTextContent('2007 · United Kingdom · XL')
})

it('keeps the pressing that the search matched, and lists the others after it loads', async () => {
	setup(makeAlbum({ pressings: [british] }))

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	expect(fetchAlbum).not.toHaveBeenCalled()

	await waitFor(() => expect(fetchAlbum).toHaveBeenCalledOnce())

	fireEvent.click(field)

	// In jsdom, an open list hides itself with the drawer, so an option has no
	// name and its text finds it.
	fireEvent.click(await screen.findByText('2008 · United States'))

	expect(field).toHaveTextContent('2008 · United States · TBD Records')

	await waitFor(() => expect(fetchRelease).toHaveBeenLastCalledWith('united', expect.anything()))
})

it('shows the cover of the release, and that of the album until it loads', async () => {
	vi.mocked(fetchRelease).mockResolvedValue(
		makeRelease({ cover: { kind: 'release', id: 'united' } }),
	)

	setup()

	const src = () => screen.getByAltText('Cover of In Rainbows').getAttribute('src')

	expect(src()).toContain('/release-group/in-rainbows/')

	await waitFor(() => expect(src()).toContain('/release/united/'))
})

it('tells that the catalog is busy', async () => {
	vi.mocked(fetchRelease).mockRejectedValue(new Error('busy'))

	setup()

	expect(await screen.findByText('MusicBrainz is busy. Trying again.')).toBeInTheDocument()
})
