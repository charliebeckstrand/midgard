'use client'

import { useMemo, useState } from 'react'
import type { AriaProps } from '../../types/aria-props'
import { joinAriaIds } from '../use-aria-ids'
import { useIdScope } from '../use-id-scope'

/**
 * Which ARIA relation a registered slot's id contributes to.
 *
 * @internal
 */
export type A11yRelation = 'labelledby' | 'describedby'

/**
 * Options for {@link useA11yScope}.
 *
 * @internal
 */
export type A11yScopeOptions<Slot extends string = never> = {
	/** Explicit scope id; falls back to a generated one. */
	id?: string
	/**
	 * Named slots mapped to the relation each feeds once it registers. Pass a
	 * stable reference (a module constant); an inline literal re-derives the
	 * scope each render.
	 */
	slots?: Record<Slot, A11yRelation>
}

/**
 * Return shape of {@link useA11yScope}.
 *
 * @typeParam Slot - Union of the slot names the scope declares.
 *
 * @internal
 */
export type A11yScope<Slot extends string = never> = {
	/** Stable scope id. */
	id: string
	/** Derive an arbitrary suffixed id within the scope. */
	sub: (suffix: string) => string
	/** Derived id for each declared slot. */
	ids: Record<Slot, string>
	/**
	 * Per-slot mount registrar: call it in a layout effect; the cleanup
	 * deregisters. The `aria-*` then changes in the same flush as the slot. From a
	 * passive effect, it changes in a later task. Focus that moves right after the
	 * commit then lands on an element with no reference to the slot.
	 *
	 * Pass the id the slot renders, which is a consumer `id` overriding the derived
	 * one. The composed `aria-*` then references the rendered element, never a
	 * dangling generated id. Omit to register the derived id. Reference-counted:
	 * the id stays until every instance of the slot unmounts.
	 */
	register: Record<Slot, (renderedId?: string) => () => void>
	/** Spreadable bag: `aria-labelledby` / `aria-describedby` composed from the slots currently registered. */
	ariaProps: AriaProps
}

/**
 * Composes `aria-labelledby` / `aria-describedby` id lists from the slots
 * currently registered (those with a positive reference count).
 *
 * @internal
 */
function bucketAriaIds(
	present: Record<string, Record<string, number>>,
	slots: Record<string, A11yRelation> | undefined,
): { labelledby: string[]; describedby: string[] } {
	const labelledby: string[] = []
	const describedby: string[] = []

	for (const key of Object.keys(slots ?? {})) {
		const slotCounts = present[key]

		if (!slotCounts) continue

		const target = slots?.[key] === 'labelledby' ? labelledby : describedby

		for (const [id, count] of Object.entries(slotCounts)) {
			if (count > 0) target.push(id)
		}
	}

	return { labelledby, describedby }
}

/**
 * Universal accessibility scope: a stable id plus slot-driven `aria-labelledby`
 * / `aria-describedby` wiring. Declare named slots and the relation each feeds.
 * The matching part registers on mount, and the composed attributes reference
 * only the slots present in the DOM, never a dangling id. Each caller declares
 * its slots. A field declares the label, description, and error slots
 * (`useControlFieldContext`). A dialog root declares the title and description
 * slots (`PanelSurface`).
 *
 * @typeParam Slot - Union of declared slot names; keys `ids` and `register`.
 * @returns An `A11yScope`: the stable `id` and `sub` deriver, per-slot `ids`,
 * the per-slot `register` mount registrars, and the composed `ariaProps`.
 *
 * @internal
 */
export function useA11yScope<Slot extends string = never>(
	options: A11yScopeOptions<Slot> = {},
): A11yScope<Slot> {
	const { id, slots } = options

	const { id: scopeId, sub } = useIdScope({ id })

	// Per slot, a multiset of the ids currently registered (rendered id → mount
	// count). Reference-counting keeps the id live while any instance holds it.
	const [present, setPresent] = useState<Record<string, Record<string, number>>>({})

	const slotKeys = useMemo(() => Object.keys(slots ?? {}) as Slot[], [slots])

	const ids = useMemo(
		() => Object.fromEntries(slotKeys.map((key) => [key, sub(key)])) as Record<Slot, string>,
		[sub, slotKeys],
	)

	const register = useMemo(() => {
		const out = {} as Record<Slot, (renderedId?: string) => () => void>

		for (const key of slotKeys) {
			out[key] = (renderedId?: string) => {
				const resolved = renderedId ?? ids[key]

				setPresent((prev) => {
					const slot = prev[key] ?? {}

					return { ...prev, [key]: { ...slot, [resolved]: (slot[resolved] ?? 0) + 1 } }
				})

				return () =>
					setPresent((prev) => {
						const slot = { ...(prev[key] ?? {}) }

						const next = (slot[resolved] ?? 0) - 1

						if (next <= 0) delete slot[resolved]
						else slot[resolved] = next

						return { ...prev, [key]: slot }
					})
			}
		}

		return out
	}, [slotKeys, ids])

	const buckets = useMemo(() => bucketAriaIds(present, slots), [present, slots])

	const labelledby = joinAriaIds(buckets.labelledby)
	const describedby = joinAriaIds(buckets.describedby)

	const ariaProps = useMemo(
		() => ({ 'aria-labelledby': labelledby, 'aria-describedby': describedby }),
		[labelledby, describedby],
	)

	return useMemo(
		() => ({ id: scopeId, sub, ids, register, ariaProps }),
		[scopeId, sub, ids, register, ariaProps],
	)
}
