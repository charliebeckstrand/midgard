// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	sameElements,
	sameFieldElements,
	sameFields,
	sameMembers,
	sameOptionalMembers,
	sameShallow,
} from '../../utilities/same-elements'

describe('sameElements', () => {
	it('matches lists with the same items in the same order', () => {
		expect(sameElements(['a', 'b'], ['a', 'b'])).toBe(true)

		expect(sameElements([], [])).toBe(true)
	})

	it('rejects a different length, order or item', () => {
		expect(sameElements(['a'], ['a', 'b'])).toBe(false)

		expect(sameElements(['a', 'b'], ['b', 'a'])).toBe(false)

		expect(sameElements([{}], [{}])).toBe(false)
	})

	it('matches undefined only to undefined', () => {
		expect(sameElements(undefined, undefined)).toBe(true)

		expect(sameElements(undefined, [])).toBe(false)

		expect(sameElements([], undefined)).toBe(false)
	})
})

describe('sameFieldElements', () => {
	it('matches new items with the same fields in the same order', () => {
		expect(sameFieldElements([{ a: 1, b: 'x' }], [{ a: 1, b: 'x' }])).toBe(true)

		expect(sameFieldElements([], [])).toBe(true)
	})

	it('rejects a different field value, field set, length, or order', () => {
		expect(sameFieldElements([{ a: 1 }], [{ a: 2 }])).toBe(false)

		expect(sameFieldElements([{ a: 1 }], [{ a: 1, b: 2 }])).toBe(false)

		expect(sameFieldElements([{ a: 1 }], [{ b: 1 }])).toBe(false)

		expect(sameFieldElements<{ a?: number }>([{ a: undefined }], [{}])).toBe(false)

		expect(sameFieldElements([{ a: 1 }], [{ a: 1 }, { a: 1 }])).toBe(false)

		expect(sameFieldElements([{ a: 1 }, { a: 2 }], [{ a: 2 }, { a: 1 }])).toBe(false)
	})

	it('compares each field by reference, one level deep', () => {
		const nested = { x: 1 }

		expect(sameFieldElements([{ nested }], [{ nested }])).toBe(true)

		expect(sameFieldElements([{ nested }], [{ nested: { x: 1 } }])).toBe(false)
	})

	it('matches undefined only to undefined', () => {
		expect(sameFieldElements(undefined, undefined)).toBe(true)

		expect(sameFieldElements(undefined, [])).toBe(false)

		expect(sameFieldElements([], undefined)).toBe(false)
	})
})

describe('sameFields', () => {
	it('rejects an absent object, and a field that the other object does not have', () => {
		expect(sameFields({ a: 1 }, undefined)).toBe(false)

		expect(sameFields({ a: undefined }, { b: undefined })).toBe(false)
	})
})

describe('sameMembers', () => {
	it('matches two sets with the same members in any order', () => {
		expect(sameMembers(new Set([1, 2, 3]), new Set([3, 1, 2]))).toBe(true)

		expect(sameMembers(new Set(), new Set())).toBe(true)
	})

	it('rejects a different size or a different member', () => {
		expect(sameMembers(new Set([1, 2]), new Set([1, 2, 3]))).toBe(false)

		expect(sameMembers(new Set([1, 2]), new Set([1, 3]))).toBe(false)
	})
})

describe('sameOptionalMembers', () => {
	it('matches two absent sets, and two sets with the same members', () => {
		expect(sameOptionalMembers(undefined, undefined)).toBe(true)

		expect(sameOptionalMembers(new Set(['a', 'b']), new Set(['b', 'a']))).toBe(true)
	})

	it('rejects an absent set beside a set, even an empty one, and a different member', () => {
		expect(sameOptionalMembers(undefined, new Set())).toBe(false)

		expect(sameOptionalMembers(new Set(), undefined)).toBe(false)

		expect(sameOptionalMembers(new Set(['a']), new Set(['b']))).toBe(false)
	})
})

describe('sameShallow', () => {
	it('matches equal primitives by Object.is', () => {
		expect(sameShallow('a', 'a')).toBe(true)

		expect(sameShallow(Number.NaN, Number.NaN)).toBe(true)

		expect(sameShallow(1, 2)).toBe(false)

		expect(sameShallow(undefined, null)).toBe(false)
	})

	it('matches a new list or plain object with the same entries', () => {
		const item = { id: 1 }

		expect(sameShallow([item, 'b'], [item, 'b'])).toBe(true)

		expect(sameShallow({ kind: 'admin', item }, { kind: 'admin', item })).toBe(true)

		expect(sameShallow(Object.assign(Object.create(null), { a: 1 }), { a: 1 })).toBe(true)
	})

	it('matches NaN in a list item or a field', () => {
		expect(sameShallow([Number.NaN], [Number.NaN])).toBe(true)

		expect(sameShallow({ a: Number.NaN }, { a: Number.NaN })).toBe(true)
	})

	it('compares one level deep only', () => {
		expect(sameShallow([{ id: 1 }], [{ id: 1 }])).toBe(false)

		expect(sameShallow({ a: 1 }, { a: 2 })).toBe(false)

		expect(sameShallow(['a'], { 0: 'a' })).toBe(false)
	})

	it('matches two dates or two maps only when they are the same object', () => {
		expect(sameShallow(new Date(0), new Date(0))).toBe(false)

		expect(sameShallow(new Map(), new Map())).toBe(false)
	})
})
