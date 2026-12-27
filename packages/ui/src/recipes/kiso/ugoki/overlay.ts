/**
 * Ugoki overlay: the fade of the parts of a full-screen viewer. Opacity only.
 *
 * Layer: kiso · Concern: backdrop motion
 */

import { duration, ease } from './base'

export const overlay = {
	initial: { opacity: 0 },
	animate: { opacity: 1 },
	exit: { opacity: 0 },
	transition: { duration: duration[150], ease: ease.out },
} as const
