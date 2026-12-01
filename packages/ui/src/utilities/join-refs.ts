import type { Ref, RefCallback } from 'react'

// The joined callbacks, keyed by the two refs. Each render with the same refs
// then gets the same callback, so React does not detach and attach the refs
// again. The weak keys let a ref and its callback go with the owner.
const joined = new WeakMap<object, WeakMap<object, RefCallback<never>>>()

/**
 * Joins two refs into one callback ref. It returns the one ref when the other is
 * absent. For the same two refs, it returns the same callback on each render,
 * so the refs keep one attachment. The callback returns a cleanup that clears
 * both refs.
 *
 * It is not a hook, so a component that renders in React Server Components,
 * such as `PolymorphicStatic`, can call it.
 *
 * @param a - The first ref.
 * @param b - The second ref.
 * @returns One ref that gives the node to both refs.
 */
export function joinRefs<T>(a: Ref<T> | undefined, b: Ref<T> | undefined): Ref<T> | undefined {
	if (!a || !b) return a ?? b

	let byB = joined.get(a)

	if (!byB) {
		byB = new WeakMap()

		joined.set(a, byB)
	}

	const cached = byB.get(b) as RefCallback<T> | undefined

	if (cached) return cached

	const callback: RefCallback<T> = (node) => {
		const cleanups = [a, b].map((ref) => {
			if (typeof ref === 'function') return ref(node)

			ref.current = node

			return undefined
		})

		return () => {
			for (const [index, ref] of [a, b].entries()) {
				const cleanup = cleanups[index]

				if (cleanup) cleanup()
				else if (typeof ref === 'function') ref(null)
				else ref.current = null
			}
		}
	}

	byB.set(b, callback as RefCallback<never>)

	return callback
}
