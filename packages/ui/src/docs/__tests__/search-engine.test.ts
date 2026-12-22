// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createSearchIndex, findMember, toPathQueries } from '../search/engine/index.ts'
import { tokenizeText } from '../search/engine/tokenize.ts'
import type { SearchEntry } from '../search/types.ts'

// The matches of the search of the docs, and their order.

const ENTRIES: readonly SearchEntry[] = [
	{
		kind: 'component',
		label: '<Button />',
		href: '/button#api-Button',
		context: 'Button',
		members: ['variant', 'onSizeChange'],
	},
	{ kind: 'page', label: 'Button', href: '/button', context: 'Components' },
	{ kind: 'page', label: 'CopyButton', href: '/copy-button', context: 'Components' },
	{ kind: 'page', label: 'Dialog', href: '/dialog', context: 'Components', keywords: ['modal'] },
	{
		kind: 'component',
		label: '<DialogPanel />',
		href: '/dialog#api-DialogPanel',
		context: 'Dialog',
		members: ['modal'],
	},
	{ kind: 'page', label: 'Grid', href: '/modules/grid', context: 'Modules' },
	{ kind: 'tab', label: 'Sorting', href: '/modules/grid/sorting', context: 'Grid' },
]

/** The hrefs of the matches of `query` in `entries`, in order. */
function search(query: string, entries: readonly SearchEntry[] = ENTRIES): string[] {
	return createSearchIndex(entries)
		.search(query)
		.map((entry) => entry.href)
}

describe('tokenizeText', () => {
	it('gives each word, and the rest of a camelCase word from each part', () => {
		expect(tokenizeText('<DialogPanel />')).toEqual(['DialogPanel', 'Panel'])

		expect(tokenizeText('onSizeChange')).toEqual(['onSizeChange', 'SizeChange', 'Change'])

		expect(tokenizeText('HTMLInput')).toEqual(['HTMLInput', 'Input'])
	})
})

describe('createSearchIndex', () => {
	it('gives no entry for an empty query', () => {
		expect(search('  ')).toEqual([])
	})

	it('puts an entry whose name is the query first, a page before its API reference', () => {
		expect(search('button').slice(0, 3)).toEqual(['/button', '/button#api-Button', '/copy-button'])
	})

	it('puts a page whose keyword is the query before a component with a prop of that name', () => {
		expect(search('modal')).toEqual(['/dialog', '/dialog#api-DialogPanel'])
	})

	it('matches the start of a word and of each part of a camelCase word, not the middle', () => {
		expect(search('change')).toEqual(['/button#api-Button'])

		expect(search('sizeChange')).toEqual(['/button#api-Button'])

		expect(search('copyb')).toEqual(['/copy-button'])

		expect(search('ton')).toEqual([])
	})

	it('corrects one letter of a word of 4 or more letters, only when nothing matches', () => {
		expect(search('buton')[0]).toBe('/button')

		expect(search('grd')).toEqual([])

		expect(search('grid srot')).toEqual([])

		expect(search('grid sortng')).toEqual(['/modules/grid/sorting'])
	})

	it('corrects two letters of a word of 6 or more letters, such as two letters in the wrong order', () => {
		expect(search('dialgo')[0]).toBe('/dialog')

		expect(search('srot')).toEqual([])
	})

	it('puts an entry whose name is the corrected query first', () => {
		const entries: SearchEntry[] = [
			{
				kind: 'page',
				label: 'IconButton',
				href: '/icon-button',
				context: 'Components',
				keywords: ['toggle button'],
			},
			{ kind: 'page', label: 'Button', href: '/button', context: 'Components' },
		]

		expect(search('buton', entries)).toEqual(['/button', '/icon-button'])
	})

	it('puts an entry that each word names before an entry that a prop matches', () => {
		const entries: SearchEntry[] = [
			{
				kind: 'component',
				label: '<Grid />',
				href: '/modules/grid#api-Grid',
				context: 'Grid',
				members: ['sortable', 'onSortChange'],
			},
			{ kind: 'tab', label: 'Sorting', href: '/modules/grid/sorting', context: 'Grid' },
		]

		expect(search('grid sort', entries)).toEqual([
			'/modules/grid/sorting',
			'/modules/grid#api-Grid',
		])
	})

	it('pairs each corrected word with its own terms, so a prop does not name the entry', () => {
		const entries: SearchEntry[] = [
			{
				kind: 'component',
				label: '<Grid />',
				href: '/modules/grid#api-Grid',
				context: 'Grid',
				members: ['filter', 'filterable'],
			},
			{ kind: 'tab', label: 'Filters', href: '/modules/grid/filters', context: 'Grid' },
		]

		expect(search('grid filter', entries)).toEqual([
			'/modules/grid/filters',
			'/modules/grid#api-Grid',
		])

		expect(search('grid filtre', entries)).toEqual([
			'/modules/grid/filters',
			'/modules/grid#api-Grid',
		])
	})

	it('does not correct a word that matches, so a near word stays out', () => {
		const entries: SearchEntry[] = [
			{ kind: 'page', label: 'Table', href: '/table', context: 'Components' },
			{ kind: 'page', label: 'Cable', href: '/cable', context: 'Components' },
		]

		expect(search('table', entries)).toEqual(['/table'])

		expect(search('tablr', entries)).toEqual(['/table'])
	})

	it('matches each word in the label or the context', () => {
		expect(search('grid sort')).toEqual(['/modules/grid/sorting'])

		expect(search('button variant')).toEqual(['/button#api-Button'])

		expect(search('button nothing')).toEqual([])
	})

	it('ignores case and the marks of a component name', () => {
		expect(search('<BUTTON')).toEqual(search('button'))
	})

	it('finds a label with accents from a query with none', () => {
		const entries: SearchEntry[] = [
			{ kind: 'tab', label: 'Ordenación', href: '/modules/grid/sorting', context: 'Grid' },
		]

		expect(search('ordenacion', entries)).toEqual(['/modules/grid/sorting'])
	})

	it('finds the singular of a plural, before a longer name that starts with the plural', () => {
		const entries: SearchEntry[] = [
			{
				kind: 'component',
				label: '<ButtonSkeleton />',
				href: '/button#api-ButtonSkeleton',
				context: 'Button',
			},
			{ kind: 'page', label: 'IconButton', href: '/icon-button', context: 'Components' },
			{ kind: 'component', label: '<Button />', href: '/button#api-Button', context: 'Button' },
			{ kind: 'page', label: 'Button', href: '/button', context: 'Components' },
		]

		const [page, api, ...rest] = search('buttons', entries)

		expect([page, api]).toEqual(['/button', '/button#api-Button'])

		expect(rest).toContain('/icon-button')
	})

	it('matches the singular of a plural as a whole word only', () => {
		const entries: SearchEntry[] = [
			{ kind: 'page', label: 'Tabs', href: '/tabs', context: 'Components' },
			{ kind: 'page', label: 'Table', href: '/table', context: 'Components' },
			{ kind: 'component', label: '<Tab />', href: '/tabs#api-Tab', context: 'Tabs' },
			{ kind: 'component', label: '<Tabs />', href: '/tabs#api-Tabs', context: 'Tabs' },
		]

		expect(search('tabs', entries)).toEqual(['/tabs', '/tabs#api-Tabs', '/tabs#api-Tab'])
	})

	it('finds the singular of a plural in `es` and in `ies`', () => {
		const entries: SearchEntry[] = [
			{ kind: 'page', label: 'Box', href: '/structure/box', context: 'Structure' },
			{ kind: 'page', label: 'Query', href: '/modules/query', context: 'Modules' },
			{ kind: 'page', label: 'Series', href: '/series', context: 'Components' },
		]

		expect(search('boxes', entries)).toEqual(['/structure/box'])

		expect(search('queries', entries)).toEqual(['/modules/query'])
	})

	it('cuts `es` only after a letter that takes it, so `states` is no plural of `stat`', () => {
		const entries: SearchEntry[] = [
			{ kind: 'page', label: 'Stat', href: '/stat', context: 'Components' },
			{ kind: 'tab', label: 'State', href: '/modules/grid/state', context: 'Grid' },
		]

		expect(search('states', entries)).toEqual(['/modules/grid/state'])
	})

	it('puts an entry that a plural names before an entry that a prop matches', () => {
		const entries: SearchEntry[] = [
			{
				kind: 'component',
				label: '<Grid />',
				href: '/modules/grid#api-Grid',
				context: 'Grid',
				members: ['row'],
			},
			{ kind: 'tab', label: 'Row', href: '/modules/table/row', context: 'Grid table' },
		]

		expect(search('grid rows', entries)).toEqual(['/modules/table/row', '/modules/grid#api-Grid'])
	})

	it('takes no singular from a word that ends in two of the letter s', () => {
		const entries: SearchEntry[] = [
			{ kind: 'page', label: 'Glas', href: '/glas', context: 'Providers' },
			{ kind: 'page', label: 'Glass', href: '/glass', context: 'Providers' },
		]

		expect(search('glass', entries)).toEqual(['/glass'])
	})

	it('puts a page before its API reference for the start of its name', () => {
		const entries: SearchEntry[] = [
			{
				kind: 'component',
				label: '<CurrencyInput />',
				href: '/currency-input#api-CurrencyInput',
				context: 'CurrencyInput',
				members: ['currency', 'locale'],
			},
			{ kind: 'page', label: 'CurrencyInput', href: '/currency-input', context: 'Components' },
			{ kind: 'page', label: 'Button', href: '/button', context: 'Components' },
			{ kind: 'page', label: 'Card', href: '/card', context: 'Components' },
		]

		expect(search('currency', entries)).toEqual([
			'/currency-input',
			'/currency-input#api-CurrencyInput',
		])
	})

	it('puts a page before a tab of the same name on a different page', () => {
		const entries: SearchEntry[] = [
			{ kind: 'tab', label: 'Filters', href: '/modules/grid/filters', context: 'Grid' },
			{ kind: 'page', label: 'Filters', href: '/modules/filters', context: 'Modules' },
		]

		expect(search('filters', entries)).toEqual(['/modules/filters', '/modules/grid/filters'])
	})

	it('puts an entry whose keyword starts with the query before an entry whose place does', () => {
		const entries: SearchEntry[] = [
			{ kind: 'tab', label: 'Sizes', href: '/modal/sizes', context: 'Modal' },
			{
				kind: 'tab',
				label: 'Panel',
				href: '/dialog/panel',
				context: 'Dialog',
				keywords: ['modal', 'popup', 'alert'],
			},
		]

		expect(search('mod', entries)).toEqual(['/dialog/panel', '/modal/sizes'])
	})
})

describe('findMember', () => {
	it('gives the prop or the event that a word of the query names', () => {
		const button = ENTRIES[0] ?? {}

		expect(findMember(button, 'button variant')).toBe('variant')

		expect(findMember(button, 'onsizechange')).toBe('onSizeChange')

		expect(findMember(button, 'button vari')).toBeUndefined()
	})
})

describe('toPathQueries', () => {
	it('gives the words of each part of the path, with no section folder', () => {
		const sections = new Set(['components', 'modules'])

		expect(toPathQueries('/components/button', sections)).toEqual(['button'])

		expect(toPathQueries('/Date-Picker/foo', sections)).toEqual(['date picker', 'foo'])

		expect(toPathQueries('/modules', sections)).toEqual([])
	})
})
