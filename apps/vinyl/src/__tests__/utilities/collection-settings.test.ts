import { expect, it } from 'vitest'
import type { CollectionSettings } from '../../utilities/collection-settings'
import { COLUMN_IDS, formatSettings, parseSettings } from '../../utilities/collection-settings'

const defaults: CollectionSettings = {
	view: 'covers',
	coverSize: 'md',
	sort: { by: 'added', direction: 'desc' },
	hidden: ['label', 'folder', 'number', 'format', 'condition', 'paid'],
	order: COLUMN_IDS,
	pins: {},
	snapshotNote: true,
}

it('reads back the settings that it wrote', () => {
	const settings: CollectionSettings = {
		view: 'grid',
		coverSize: 'lg',
		sort: { by: 'paid', direction: 'asc' },
		hidden: [],
		order: COLUMN_IDS.toReversed(),
		pins: { title: 'left', rating: 'none' },
		snapshotNote: false,
	}

	expect(parseSettings(formatSettings(settings))).toEqual(settings)
})

it.each([
	['no cookie', undefined],
	['a cookie that is no JSON', '{'],
	['a cookie of another shape', '[1]'],
	['null', 'null'],
	[
		'values that it does not know',
		'{"view":"wall","coverSize":9,"sort":["price","up"],"hidden":"all","order":{},"pins":{"title":"top","gone":"left"},"snapshotNote":"no"}',
	],
])('has the defaults with %s', (_, cookie) => {
	expect(parseSettings(cookie)).toEqual(defaults)
})

it('drops a column that is gone, and puts a new one last', () => {
	const cookie = JSON.stringify({ hidden: ['gone', 'paid'], order: ['title', 'gone', 'title'] })

	const { hidden, order } = parseSettings(cookie)

	expect(hidden).toEqual(['paid'])

	expect(order).toEqual(['title', ...COLUMN_IDS.filter((id) => id !== 'title')])
})
