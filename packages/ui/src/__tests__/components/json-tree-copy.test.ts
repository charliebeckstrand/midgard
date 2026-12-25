// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { copyValueText, findCopyTarget } from '../../components/json-tree/json-tree-copy'
import { flattenTree } from '../../components/json-tree/json-tree-utilities'
import type { JsonValue } from '../../components/json-tree/types'

/** The copy path and the value of each row of `data`, by the node paths that the tree gives its rows. */
function targets(data: JsonValue, rootKey?: string) {
	return flattenTree({
		data,
		rootKey,
		isOpen: () => true,
		search: '',
		filter: false,
		searchIndex: new WeakMap(),
	})
		.filter((node) => node.type !== 'branch-close')
		.map((node) => {
			const target = findCopyTarget(data, rootKey, node.path)

			return [target?.path, target?.value === node.value]
		})
}

describe('findCopyTarget', () => {
	it('writes an array index in brackets and a key after a dot', () => {
		expect(targets({ items: [{ name: 'Ada' }] })).toEqual([
			['', true],
			['items', true],
			['items[0]', true],
			['items[0].name', true],
		])
	})

	it('starts with the bracket of an index when the root is an array', () => {
		expect(targets([[1], 2])).toEqual([
			['', true],
			['[0]', true],
			['[0][0]', true],
			['[1]', true],
		])
	})

	it.for<[string, string]>([
		['my key', '["my key"]'],
		['a.b', '["a.b"]'],
		['a\\.b\\', '["a\\\\.b\\\\"]'],
		['line\nbreak', '["line\\nbreak"]'],
		['say "hi"', '["say \\"hi\\""]'],
		['', '[""]'],
		['0', '["0"]'],
		['$id_1', '$id_1'],
		['naïve', 'naïve'],
	])('writes the key %j as %s', ([key, path]) => {
		expect(targets({ [key]: { x: 1 } })).toEqual([
			['', true],
			[path, true],
			[`${path}.x`, true],
		])
	})

	it.for(['user', 'a.b', 'a..b', '', '$'])('leaves the root key %j out of the path', (rootKey) => {
		expect(targets({ name: { first: 'Ada' } }, rootKey)).toEqual([
			['', true],
			['name', true],
			['name.first', true],
		])
	})

	it('gives null for a path that the data does not hold', () => {
		expect(findCopyTarget({ a: 1 }, undefined, '$.b')).toBeNull()

		expect(findCopyTarget({ a: 1 }, undefined, '$.a.b')).toBeNull()

		expect(findCopyTarget({ a: 1 }, undefined, '$.toString')).toBeNull()
	})
})

describe('copyValueText', () => {
	it.for<[JsonValue, string]>([
		['say "hi"\n', 'say "hi"\n'],
		[19.99, '19.99'],
		[false, 'false'],
		[null, 'null'],
		[[], '[]'],
		[{ a: [1] }, '{\n  "a": [\n    1\n  ]\n}'],
	])('copies %j as text', ([value, text]) => {
		expect(copyValueText(value)).toBe(text)
	})
})
