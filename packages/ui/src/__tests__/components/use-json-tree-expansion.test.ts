import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { JsonValue } from '../../components/json-tree'
import { flattenTree } from '../../components/json-tree/json-tree-utilities'
import {
	unionExpandedSet,
	useJsonTreeExpansion,
} from '../../components/json-tree/use-json-tree-expansion'

describe('unionExpandedSet', () => {
	it('adds the paths that are not in the set', () => {
		expect(unionExpandedSet(new Set(['$']), new Set(['$', '$.a']))).toEqual(new Set(['$', '$.a']))
	})

	// A union that adds no path reports nothing, so the seed does not call onExpandedChange.
	it('returns undefined when the set holds each path', () => {
		expect(unionExpandedSet(new Set(['$', '$.a']), new Set(['$.a']))).toBeUndefined()
	})

	it('does not mutate the original set', () => {
		const original = new Set(['a'])

		unionExpandedSet(original, new Set(['b']))

		expect(original).toEqual(new Set(['a']))
	})
})

type Options = Parameters<typeof useJsonTreeExpansion>[0]

/** Options of an uncontrolled tree, with a memory of its own, so no case sees the toggles of another. */
function makeUncontrolled(): Options {
	return {
		expanded: undefined,
		onExpandedChange: undefined,
		collapsible: true,
		defaultExpandDepth: 1,
		memory: { current: new Map() },
	}
}

describe('useJsonTreeExpansion', () => {
	describe('uncontrolled', () => {
		it('resolves the depth default per render, with no seed', () => {
			const { result } = renderHook(() => useJsonTreeExpansion(makeUncontrolled()))

			expect(result.current.isOpen('$', 0, false)).toBe(true)

			expect(result.current.isOpen('$.a', 1, false)).toBe(false)
		})

		it('opens an auto-open path below the depth default', () => {
			const { result } = renderHook(() =>
				useJsonTreeExpansion({ ...makeUncontrolled(), autoOpen: new Set(['$.a']) }),
			)

			expect(result.current.isOpen('$.a', 1, false)).toBe(true)

			expect(result.current.isOpen('$.b', 1, false)).toBe(false)
		})

		it('keeps a user toggle over the default rules', () => {
			const { result } = renderHook(() =>
				useJsonTreeExpansion({ ...makeUncontrolled(), autoOpen: new Set(['$.a']) }),
			)

			act(() => {
				result.current.toggle('$', true, false)
			})

			act(() => {
				result.current.toggle('$.a', true, false)
			})

			act(() => {
				result.current.toggle('$.b', false, false)
			})

			expect(result.current.isOpen('$', 0, false)).toBe(false)

			expect(result.current.isOpen('$.a', 1, false)).toBe(false)

			expect(result.current.isOpen('$.b', 1, false)).toBe(true)
		})

		it('records nothing for a branch that the filter empties', () => {
			const options = makeUncontrolled()

			const { result } = renderHook(() => useJsonTreeExpansion(options))

			expect(result.current.isOpen('$', 0, true)).toBe(false)

			act(() => {
				result.current.toggle('$', false, true)
			})

			expect(options.memory.current.size).toBe(0)

			// The filter goes, and the depth default applies again.
			expect(result.current.isOpen('$', 0, false)).toBe(true)
		})

		it('does not report a toggle, because the callback is for controlled mode', () => {
			const onExpandedChange = vi.fn()

			const { result } = renderHook(() =>
				useJsonTreeExpansion({ ...makeUncontrolled(), onExpandedChange }),
			)

			act(() => {
				result.current.toggle('$', true, false)
			})

			expect(onExpandedChange).not.toHaveBeenCalled()
		})

		it('seeds its toggles from the memory, and writes each toggle through', () => {
			const options = { ...makeUncontrolled(), memory: { current: new Map([['$.a', true]]) } }

			const { result } = renderHook(() => useJsonTreeExpansion(options))

			expect(result.current.isOpen('$.a', 1, false)).toBe(true)

			act(() => {
				result.current.toggle('$', true, false)
			})

			expect(options.memory.current).toEqual(
				new Map([
					['$.a', true],
					['$', false],
				]),
			)
		})

		// B06-C12: the old hook seeded the open set once, from the first `data`.
		// A null placeholder gave an empty seed, and the payload rendered collapsed.
		it('opens the payload to the depth default after a null placeholder', () => {
			const { result, rerender } = renderHook(
				({ data }: { data: JsonValue }) => {
					const { isOpen } = useJsonTreeExpansion(makeUncontrolled())

					return flattenTree({
						data,
						rootKey: undefined,
						isOpen,
						search: '',
						filter: false,
						searchIndex: new WeakMap(),
					})
				},
				{ initialProps: { data: null as JsonValue } },
			)

			rerender({ data: { a: { b: 1 } } })

			expect(result.current[0]).toMatchObject({ type: 'branch-open', path: '$', open: true })

			expect(result.current[1]).toMatchObject({ type: 'branch-open', path: '$.a', open: false })
		})
	})

	describe('controlled', () => {
		it('resolves open state from the controlled set alone', () => {
			const { result } = renderHook(() =>
				useJsonTreeExpansion({
					memory: { current: new Map() },
					expanded: new Set(['$.a']),
					onExpandedChange: vi.fn(),
					collapsible: true,
					defaultExpandDepth: 1,
					autoOpen: new Set(['$.b']),
				}),
			)

			expect(result.current.isOpen('$', 0, false)).toBe(false)

			expect(result.current.isOpen('$.a', 1, false)).toBe(true)

			expect(result.current.isOpen('$.b', 1, false)).toBe(false)
		})

		it('reports a toggle that adds a path', () => {
			const onExpandedChange = vi.fn()

			const { result } = renderHook(() =>
				useJsonTreeExpansion({
					memory: { current: new Map() },
					expanded: new Set(['x']),
					onExpandedChange,
					collapsible: true,
					defaultExpandDepth: 1,
				}),
			)

			act(() => {
				result.current.toggle('y', false, false)
			})

			expect(onExpandedChange).toHaveBeenCalledWith(new Set(['x', 'y']))
		})

		it('reports a toggle that removes a path', () => {
			const onExpandedChange = vi.fn()

			const { result } = renderHook(() =>
				useJsonTreeExpansion({
					memory: { current: new Map() },
					expanded: new Set(['x']),
					onExpandedChange,
					collapsible: true,
					defaultExpandDepth: 1,
				}),
			)

			act(() => {
				result.current.toggle('x', true, false)
			})

			expect(onExpandedChange).toHaveBeenCalledWith(new Set())
		})

		it('stays controlled when expanded turns undefined, and reads it as an empty set (§7.3)', () => {
			const seeded: Options = { ...makeUncontrolled(), expanded: new Set(['$']) }

			const { result, rerender } = renderHook((options: Options) => useJsonTreeExpansion(options), {
				initialProps: seeded,
			})

			rerender(makeUncontrolled())

			// The depth default would open the root.
			expect(result.current.isOpen('$', 0, false)).toBe(false)
		})

		it('does nothing when no onExpandedChange is provided', () => {
			const { result } = renderHook(() =>
				useJsonTreeExpansion({
					memory: { current: new Map() },
					expanded: new Set(['x']),
					onExpandedChange: undefined,
					collapsible: true,
					defaultExpandDepth: 1,
				}),
			)

			act(() => {
				result.current.toggle('y', false, false)
			})

			expect(result.current.isOpen('y', 0, false)).toBe(false)
		})
	})
})
