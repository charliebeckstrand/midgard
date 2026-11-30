'use client'

import type { RefCallback } from 'react'
import { useScrollRegion } from '../hooks/use-scroll-region'
import { useLandmark } from '../primitives/landmark/use-landmark'

/**
 * The Tab stop of the box in which the content of a layout scrolls. One rule
 * for each layout: the box is a Tab stop while it scrolls
 * ({@link useScrollRegion}) only inside the main landmark of another layout,
 * as a layout in a box on a page. There, the box is content of the page, and a
 * keyboard can scroll text that has no control in it. As the shell of the
 * page, the box takes the place of the document, so it is not a Tab stop. The
 * arrow keys scroll it from its main landmark and from each control in it.
 *
 * @returns A callback ref for the scroll box, or `undefined` for the shell of the page.
 *
 * @internal
 */
export function useLayoutScrollStop(): RefCallback<HTMLElement> | undefined {
	const scrollRegionRef = useScrollRegion()

	return useLandmark() === 'main' ? scrollRegionRef : undefined
}
