import { expect, it } from 'vitest'
import type { CollectionSettings } from '../../utilities/collection-settings'
import { COLUMN_IDS, formatSettings, parseSettings } from '../../utilities/collection-settings'

const defaults: CollectionSettings = {
	view: 'wall',
	picture: 'cover',
	coverSize: 'md',
	sort: { by: 'added', direction: 'desc' },
	hidden: ['label', 'folder', 'number', 'format', 'condition'],
	order: COLUMN_IDS,
	pins: {},
}

it('reads back the settings that it wrote', () => {
	const settings: CollectionSettings = {
		view: 'list',
		picture: 'record',
		coverSize: 'lg',
		sort: { by: 'rating', direction: 'asc' },
		hidden: [],
		order: COLUMN_IDS.toReversed(),
		pins: { title: 'left', rating: 'none' },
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
		'{"view":"table","picture":"disc","coverSize":9,"sort":["price","up"],"hidden":"all","order":{},"pins":{"title":"top","gone":"left"}}',
	],
])('has the defaults with %s', (_, cookie) => {
	expect(parseSettings(cookie)).toEqual(defaults)
})

it('reads the list from a cookie that names it `grid`', () => {
	expect(parseSettings('{"view":"grid"}').view).toBe('list')
})

it('reads the picture from a cookie that names it `wallPicture`', () => {
	expect(parseSettings('{"wallPicture":"record"}').picture).toBe('record')
})

it('drops a column that is gone, and puts a new one last', () => {
	const cookie = JSON.stringify({ hidden: ['gone', 'rating'], order: ['title', 'gone', 'title'] })

	const { hidden, order } = parseSettings(cookie)

	expect(hidden).toEqual(['rating'])

	expect(order).toEqual(['title', ...COLUMN_IDS.filter((id) => id !== 'title')])
})
