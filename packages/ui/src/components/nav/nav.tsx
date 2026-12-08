'use client'

import type { ComponentProps } from 'react'
import { useMemo } from 'react'
import { CurrentRoot } from '../../primitives/current/current-root'
import { partitionByType } from '../../utilities/children'
import { NavContents } from './nav-content'

/** Props for {@link Nav}: the active `value` and a change callback, plus native `<nav>` attributes (less `onChange` and `defaultValue`). */
export type NavProps = Omit<ComponentProps<'nav'>, 'onChange' | 'defaultValue'> & {
	/** Controlled active value. Pair it with `onValueChange`. */
	value?: string | null
	/** Initial active value when uncontrolled. */
	defaultValue?: string
	/** Fires when the active value changes. */
	onValueChange?: (value: string | null) => void
}

/**
 * A navigation landmark that marks the item of its active `value` as current.
 * It broadcasts the `value` to descendants via the current-item context.
 *
 * @remarks
 * A {@link NavContents} child renders after the `<nav>`, not in it. The panels
 * are page content, so they stay out of the navigation landmark. They still
 * read the active `value` of the `Nav`. All other children render in the
 * `<nav>`. The `Stepper` keeps its `StepperPanels` out of its step row in the
 * same way.
 */
export function Nav({
	value,
	defaultValue,
	onValueChange,
	className,
	children,
	...props
}: NavProps) {
	// The panels are page content, not navigation, so they render after the
	// landmark.
	const { matched: contents, rest } = useMemo(
		() => partitionByType(children, NavContents),
		[children],
	)

	return (
		<CurrentRoot value={value} defaultValue={defaultValue} onValueChange={onValueChange}>
			<nav data-slot="nav" className={className} {...props}>
				{rest}
			</nav>
			{contents}
		</CurrentRoot>
	)
}
