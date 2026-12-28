import { expect, it } from 'vitest'
import { gridColumns } from '../../components/record-grid/grid-columns'
import { FOLDERS, makeRecord } from '../fixtures'

it('gives the text of each cell to Copy, but the cover', () => {
	const record = makeRecord({
		year: undefined,
		releasedOn: '2008-01-01',
		label: 'TBD Records',
		catalogNumber: 'TBD0001',
		folderId: 'office',
		format: '12-inch',
		discs: 2,
		mediaCondition: 'NM',
		price: { amount: 18.5, currency: 'CAD' },
		rating: 4,
	})

	expect(gridColumns('md', FOLDERS).map(({ id, value }) => [id, value?.(record)])).toEqual([
		['Cover', undefined],
		['title', 'In Rainbows'],
		['artist', 'Radiohead'],
		['year', 2008],
		['label', 'TBD Records'],
		['folder', 'Office'],
		['number', 'TBD0001'],
		['format', '2 × 12-inch'],
		['condition', 'Near mint'],
		['paid', '18.5 CAD'],
		['rating', 4],
		['added', '2026-12-27T20:00:00.000Z'],
	])
})
