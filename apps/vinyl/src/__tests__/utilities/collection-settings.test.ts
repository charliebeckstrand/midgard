import { expect, it } from 'vitest'
import type { CollectionSettings } from '../../utilities/collection-settings'
import { formatSettings, parseSettings } from '../../utilities/collection-settings'

const defaults: CollectionSettings = {
	view: 'wall',
	picture: 'cover',
	coverSize: 'md',
	sort: { by: 'added', direction: 'desc' },
}

it('reads back the settings that it wrote', () => {
	const settings: CollectionSettings = {
		view: 'list',
		picture: 'record',
		coverSize: 'lg',
		sort: { by: 'rating', direction: 'asc' },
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
		'{"view":"table","picture":"disc","coverSize":9,"sort":["price","up"]}',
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

it('drops the columns of an older cookie', () => {
	const cookie = '{"view":"list","hidden":["artist"],"order":["title"],"pins":{"title":"left"}}'

	expect(parseSettings(cookie)).toEqual({ ...defaults, view: 'list' })
})
