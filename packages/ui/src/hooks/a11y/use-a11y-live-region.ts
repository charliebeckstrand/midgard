'use client'

import { useMemo } from 'react'
import { cn } from '../../core/cn'

/**
 * Announcement urgency.
 *
 * @internal
 */
export type A11yLiveLevel = 'polite' | 'assertive'

/**
 * Options for {@link useA11yLiveRegion}.
 *
 * @internal
 */
export type A11yLiveRegionOptions = {
	/** Announcement urgency. `'assertive'` interrupts; `'polite'` waits. @defaultValue 'polite' */
	level?: A11yLiveLevel
	/** Read the region as a whole on change rather than only the diff. @defaultValue true */
	atomic?: boolean
	/** Visually hide the region (`sr-only`) while keeping it in the a11y tree. @defaultValue false */
	srOnly?: boolean
	/** Extra classes merged after the visibility class. */
	className?: string
}

/**
 * Return shape of {@link useA11yLiveRegion}: the bag to spread onto the region element.
 *
 * @internal
 */
export type A11yLiveRegionProps = {
	role: 'status' | 'alert'
	'aria-live': A11yLiveLevel
	'aria-atomic': boolean
	className?: string
}

/**
 * Props for a live region the consumer fills with children: a `status` or
 * `alert` live region with matching `aria-live` and `aria-atomic`, optionally
 * visually hidden. For an announcement with no visible home, use `announce` or
 * `useA11yAnnouncements` instead.
 *
 * @returns An `A11yLiveRegionProps` bag to spread onto the region element:
 * `role`, `aria-live`, `aria-atomic`, and `className`. `role` is `'status'` for
 * polite and `'alert'` for assertive; `className` merges the `sr-only` class
 * with any passed `className`, or stays undefined.
 * @see {@link useA11yAnnouncements}
 *
 * @internal
 */
export function useA11yLiveRegion({
	level = 'polite',
	atomic = true,
	srOnly = false,
	className,
}: A11yLiveRegionOptions = {}): A11yLiveRegionProps {
	return useMemo(
		() => ({
			role: level === 'assertive' ? 'alert' : 'status',
			'aria-live': level,
			'aria-atomic': atomic,
			className: cn(srOnly && 'sr-only', className) || undefined,
		}),
		[level, atomic, srOnly, className],
	)
}
