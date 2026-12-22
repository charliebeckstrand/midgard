// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
	buildSearchIndex,
	collectMatchPaths,
	collectPaths,
	encodePathSegment,
	filterEntries,
	flattenTree,
	getEntries,
	isBranch,
	joinPath,
	matchesSearch,
	normalizeSearch,
	packNodeSearch,
	resolveBranchOpen,
	unpackNodeSearch,
	valueType,
} from '../../components/json-tree/json-tree-utilities'
import type { JsonValue } from '../../components/json-tree/types'

describe('normalizeSearch', () => {
	it('returns an empty, non-filtering search for undefined / null', () => {
		expect(normalizeSearch(undefined)).toEqual({ value: '', filter: false })
	})

	it('treats a bare string as a non-filtering search', () => {
		expect(normalizeSearch('term')).toEqual({ value: 'term', filter: false })
	})

	it('honors a filter flag on the object form', () => {
		expect(normalizeSearch({ value: 'term', filter: true })).toEqual({
			value: 'term',
			filter: true,
		})
	})

	it('defaults the filter flag to false when omitted', () => {
		expect(normalizeSearch({ value: 'term' })).toEqual({ value: 'term', filter: false })
	})
})

describe('collectMatchPaths', () => {
	it('collects every branch on the path to a match and prunes the rest', () => {
		const data: JsonValue = {
			hit: { inner: { needle: 'x' } },
			miss: { other: { value: 1 } },
		}

		const index = buildSearchIndex(data, 'needle')

		const paths = collectMatchPaths(data, undefined, index)

		expect(paths).toEqual(new Set(['$', '$.hit', '$.hit.inner']))
	})

	it('returns an empty set when nothing matches', () => {
		const data: JsonValue = { a: { b: 1 } }

		const index = buildSearchIndex(data, 'zzz')

		expect(collectMatchPaths(data, undefined, index).size).toBe(0)
	})
})

describe('isBranch', () => {
	it('returns true for objects and arrays', () => {
		expect(isBranch({})).toBe(true)

		expect(isBranch([])).toBe(true)
	})

	it('returns false for primitives and null', () => {
		expect(isBranch('s')).toBe(false)

		expect(isBranch(0)).toBe(false)

		expect(isBranch(true)).toBe(false)

		expect(isBranch(null)).toBe(false)
	})
})

describe('getEntries', () => {
	it('returns [index, value] pairs for an array', () => {
		expect(getEntries(['a', 'b'])).toEqual([
			[0, 'a'],
			[1, 'b'],
		])
	})

	it('returns Object.entries for an object', () => {
		expect(getEntries({ a: 1, b: 2 })).toEqual([
			['a', 1],
			['b', 2],
		])
	})

	it('returns [] for primitives and null', () => {
		expect(getEntries('s')).toEqual([])

		expect(getEntries(null)).toEqual([])
	})
})

describe('matchesSearch', () => {
	it('ignores the accents of a key and of a value', () => {
		expect(matchesSearch('café', 1, 'cafe')).toBe(true)

		expect(matchesSearch('city', 'São Paulo', 'sao')).toBe(true)

		expect(matchesSearch('name', 'cafe', 'CAFÉ')).toBe(true)
	})

	it('returns false when term is empty', () => {
		expect(matchesSearch('key', 'value', '')).toBe(false)
	})

	it('matches against the key (case-insensitive)', () => {
		expect(matchesSearch('Name', 'Alice', 'name')).toBe(true)
	})

	it('matches against a primitive value (case-insensitive)', () => {
		expect(matchesSearch('k', 'Alice', 'alice')).toBe(true)
	})

	it('does not match against the text of a branch value', () => {
		expect(matchesSearch('k', { nested: 'alice' }, 'object')).toBe(false)

		expect(matchesSearch('k', ['alice'], 'alice')).toBe(false)
	})
})

describe('buildSearchIndex', () => {
	it('marks each branch that holds a match, also after a direct match in the same branch', () => {
		const tree = { first: 'needle', outer: { inner: 'needle' }, other: 'no' }

		const index = buildSearchIndex(tree, 'needle')

		expect(index.get(tree)).toBe(true)

		expect(index.get(tree.outer)).toBe(true)
	})

	it('returns an empty index for an empty term', () => {
		const tree = { a: 'x' }

		expect(buildSearchIndex(tree, '').get(tree)).toBeUndefined()
	})
})

describe('packNodeSearch', () => {
	const tree = { a: 'needle', b: 'no', c: { d: 'needle' } }

	const state = { term: 'needle', filter: true, index: buildSearchIndex(tree, 'needle') }

	it('keeps a root branch and counts the entries that the filter keeps', () => {
		expect(unpackNodeSearch(packNodeSearch(state, undefined, tree, true))).toEqual({
			highlighted: false,
			hasMatch: true,
			filtered: true,
			hidden: false,
			kept: 2,
		})
	})

	it('hides a root leaf that does not match', () => {
		expect(unpackNodeSearch(packNodeSearch(state, undefined, 'no', true)).hidden).toBe(true)
	})
})

describe('resolveBranchOpen', () => {
	const branch = {
		collapsible: true,
		controlled: false,
		expandedHas: false,
		emptied: false,
		userOpen: undefined,
		hasMatch: false,
		depth: 1,
		defaultExpandDepth: 1,
	} as const

	it.each([
		['closes a branch at the depth default', {}, false],
		['opens a branch above the depth default', { depth: 0 }, true],
		['opens a match below the depth default', { hasMatch: true }, true],
		['keeps the toggle of the reader over a match', { hasMatch: true, userOpen: false }, false],
		['closes an emptied branch over a toggle', { emptied: true, userOpen: true }, false],
		['closes an emptied branch over a match', { emptied: true, hasMatch: true }, false],
		[
			'follows the controlled set over the filter',
			{ controlled: true, expandedHas: true, emptied: true },
			true,
		],
		['ignores a toggle in a controlled tree', { controlled: true, userOpen: true }, false],
		['keeps a fixed branch open', { collapsible: false, controlled: true, emptied: true }, true],
	] as const)('%s', (_name, options, open) => {
		expect(resolveBranchOpen({ ...branch, ...options })).toBe(open)
	})
})

describe('filterEntries', () => {
	it('keeps entries whose key or value matches the term', () => {
		const entries: [string | number, JsonValue][] = [
			['name', 'Alice'],
			['age', 30],
		]

		expect(filterEntries(entries, 'alice', buildSearchIndex({}, 'alice'))).toEqual([
			['name', 'Alice'],
		])
	})

	it('keeps branch entries whose subtree contains a match', () => {
		const data = { outer: { inner: 'needle' } }

		const entries = getEntries(data)

		expect(filterEntries(entries, 'needle', buildSearchIndex(data, 'needle'))).toEqual(entries)
	})

	it('uses the supplied search index to decide branch inclusion', () => {
		const data = { a: 1, b: { deep: 'match' } }

		const index = buildSearchIndex(data, 'match')

		expect(filterEntries(getEntries(data), 'match', index)).toHaveLength(1)
	})
})

describe('collectPaths', () => {
	it('returns an empty set for primitives', () => {
		expect(collectPaths('x')).toEqual(new Set())
	})

	it('returns one path per branch node anchored at $', () => {
		const paths = collectPaths({ a: { b: 1 }, c: 2 })

		expect(paths.has('$')).toBe(true)

		expect(paths.has('$.a')).toBe(true)

		expect(paths.has('$.c')).toBe(false) // 2 is a leaf, not a branch
	})

	it('honors a maxDepth cap', () => {
		const paths = collectPaths({ a: { b: { c: 1 } } }, undefined, 1)

		expect(paths.has('$')).toBe(true)

		expect(paths.has('$.a')).toBe(false)
	})

	it('uses the supplied root key', () => {
		expect(collectPaths({ a: 1 }, 'data').has('data')).toBe(true)
	})

	it('does not collide a dotted key with a genuine nested path', () => {
		// The nested branch $.a.b and the sibling whose key is literally "a.b"
		// must resolve to distinct paths, or their expand state cross-wires.
		const paths = collectPaths({ a: { b: { x: 1 } }, 'a.b': { y: 2 } })

		expect(paths.has('$.a.b')).toBe(true) // a → b nested branch

		expect(paths.has('$.a\\.b')).toBe(true) // the "a.b" sibling branch

		expect(paths.size).toBe(4) // $, $.a, $.a.b, $.a\.b
	})
})

describe('joinPath / encodePathSegment', () => {
	it('joins ordinary keys without escaping', () => {
		expect(joinPath('$', 'a')).toBe('$.a')

		expect(joinPath('$.a', 'b')).toBe('$.a.b')

		expect(encodePathSegment('a')).toBe('a')
	})

	it('escapes the separator so a dotted key cannot masquerade as a nested path', () => {
		expect(joinPath('$', 'a.b')).toBe('$.a\\.b')

		expect(joinPath('$', 'a.b')).not.toBe(joinPath(joinPath('$', 'a'), 'b'))

		expect(encodePathSegment('a\\b')).toBe('a\\\\b')
	})
})

describe('valueType', () => {
	it('maps each JSON primitive to its label', () => {
		expect(valueType(null)).toBe('null')

		expect(valueType('s')).toBe('string')

		expect(valueType(1)).toBe('number')

		expect(valueType(true)).toBe('boolean')
	})
})

const openFrom = (paths: string[]) => (path: string) => paths.includes(path)

/**
 * Flattens `data` with each branch closed and no search, and with `overrides`
 * on top of these defaults.
 */
const flatten = (data: JsonValue, overrides: Partial<Parameters<typeof flattenTree>[0]> = {}) =>
	flattenTree({
		data,
		rootKey: undefined,
		isOpen: openFrom([]),
		search: '',
		filter: false,
		searchIndex: new WeakMap(),
		...overrides,
	})

describe('flattenTree', () => {
	it('asks the resolver for each branch, with its depth', () => {
		const isOpen = vi.fn((_path: string, depth: number) => depth < 1)

		const nodes = flatten({ outer: { inner: 1 } }, { isOpen })

		expect(isOpen.mock.calls).toEqual([
			['$', 0, false],
			['$.outer', 1, false],
		])

		expect(nodes.map((n) => n.type)).toEqual(['branch-open', 'branch-open', 'branch-close'])
	})

	it('emits a single branch-open row for a collapsed root', () => {
		const tree = { a: 1 }

		const nodes = flatten(tree)

		expect(nodes).toHaveLength(1)

		expect(nodes[0]?.type).toBe('branch-open')
	})

	it('flags leaves matching the search term as highlighted', () => {
		const tree = { name: 'Alice' }

		const nodes = flatten(tree, { isOpen: openFrom(['$']), search: 'alice' })

		const leaf = nodes.find((n) => n.type === 'leaf')

		expect(leaf?.highlighted).toBe(true)
	})

	it('recurses into open nested branches, tracking depth as it descends', () => {
		const tree = { outer: { inner: { leaf: 1 } } }

		const nodes = flatten(tree, { isOpen: openFrom(['$', '$.outer', '$.outer.inner']) })

		expect(nodes.map((n) => n.type)).toEqual([
			'branch-open',
			'branch-open',
			'branch-open',
			'leaf',
			'branch-close',
			'branch-close',
			'branch-close',
		])

		expect(nodes.find((n) => n.type === 'leaf')?.depth).toBe(3)
	})

	it('drops leaves that do not match when filter is enabled', () => {
		const tree = { a: 'yes', b: 'no' }

		const index = buildSearchIndex(tree, 'yes')

		const nodes = flatten(tree, {
			isOpen: openFrom(['$']),
			search: 'yes',
			filter: true,
			searchIndex: index,
		})

		expect(nodes.filter((n) => n.type === 'leaf')).toHaveLength(1)
	})

	it('tells the resolver which branch the filter empties', () => {
		const tree = { tags: ['a'], other: { tags: 1 } }

		const isOpen = vi.fn((_path: string, _depth: number, emptied: boolean) => !emptied)

		const nodes = flatten(tree, {
			isOpen,
			search: 'tags',
			filter: true,
			searchIndex: buildSearchIndex(tree, 'tags'),
		})

		expect(isOpen.mock.calls).toEqual([
			['$', 0, false],
			['$.tags', 1, true],
			['$.other', 1, false],
		])

		expect(nodes.find((node) => node.path === '$.tags')).toMatchObject({
			type: 'branch-open',
			open: false,
			emptied: true,
		})
	})

	it('keeps every row when filter is enabled with no search term', () => {
		const tree = { a: 'yes', b: { c: 'no' } }

		const isOpen = openFrom(['$', '$.b'])

		const nodes = flatten(tree, { isOpen, filter: true })

		expect(nodes).toEqual(flatten(tree, { isOpen }))

		expect(nodes.filter((n) => n.type === 'leaf')).toHaveLength(2)
	})
})
