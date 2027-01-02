// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { RecordTracks } from '../../components/record-view/record-tracks'
import type { Track } from '../../types'

const makeTracks = (count: number): Track[] =>
	Array.from({ length: count }, (_, index) => ({
		position: `A${index + 1}`,
		title: `Song ${index + 1}`,
	}))

const setup = (count: number) => render(<RecordTracks sides={[{ tracks: makeTracks(count) }]} />)

it.each([1, 12, 42])('shows all %i tracks in playing order in one list', (count) => {
	setup(count)
	const list = screen.getByRole('list', { name: 'Tracks' })
	expect(
		within(list)
			.getAllByRole('listitem')
			.map((row) => row.textContent),
	).toEqual(makeTracks(count).map((track) => track.position + track.title))

	expect(screen.queryByRole('button')).toBeNull()
})

it('gives each length one column', () => {
	const lengths = new Map([
		[0, 179],
		[11, 998],
	])

	const tracks = makeTracks(12).map((track, index) => ({ ...track, seconds: lengths.get(index) }))

	render(<RecordTracks sides={[{ tracks }]} />)

	const rows = screen.getAllByRole('listitem')
	const places = rows.map((row) => row.querySelector('[data-longest="16:38"]'))

	expect(places.map((place) => place?.textContent)).toEqual([
		'2:59',
		...Array.from({ length: 10 }, () => ''),
		'16:38',
	])

	for (const place of places) expect(place).toHaveClass('after:content-[attr(data-longest)]')

	// A word that is wider than the title breaks, so it does not go over the length.
	for (const title of screen.getAllByText(/^Song/)) expect(title).toHaveClass('wrap-break-word')
})

it('has no place for the lengths when no track has one', () => {
	setup(3)

	for (const row of screen.getAllByRole('listitem')) {
		expect(row.querySelector('[data-longest]')).toBeNull()
	}
})

it('has a heading and a list for each side, with one width for the lengths', () => {
	const [first, second] = makeTracks(2)

	render(
		<RecordTracks
			sides={[
				{ name: 'C', tracks: first ? [{ ...first, seconds: 59 }] : [] },
				{ name: 'D', tracks: second ? [{ ...second, seconds: 998 }] : [] },
			]}
		/>,
	)

	expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
		'Side C',
		'Side D',
	])

	for (const [name, title] of [
		['Side C', 'Song 1'],
		['Side D', 'Song 2'],
	]) {
		const list = screen.getByRole('list', { name })

		expect(list).toHaveTextContent(title ?? '')

		expect(list.querySelector('[data-longest]')).toHaveAttribute('data-longest', '16:38')
	}
})
