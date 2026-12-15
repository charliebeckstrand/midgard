import type { CSSProperties } from 'react'

/**
 * A class that gives `--length-ratio`: one length over another, as a number,
 * for a CSS function that takes a number, such as `scale()` or `sqrt()`. The
 * lengths of the prepaint are in container units, so the ratio needs a
 * division of two lengths. {@link lengthRatio} gives the two lengths.
 *
 * @fallback bug WebKit gives `0` for the trigonometry of a length in `cq` units until enhanced
 *
 * An engine that divides a length by a length takes the quotient. An engine
 * without that arithmetic takes `tan(atan2(of, to))`, which is the same
 * number. WebKit can divide, so it does not take the trigonometry.
 *
 * @internal
 */
export const LENGTH_RATIO =
	'[--length-ratio:tan(atan2(var(--length-ratio-of),var(--length-ratio-to)))] supports-[scale:calc(1px/1px)]:[--length-ratio:calc(var(--length-ratio-of)/var(--length-ratio-to))]'

/** The two lengths of {@link LENGTH_RATIO}: `of` over `to`, each a CSS length. @internal */
export function lengthRatio(of: string, to: string): CSSProperties {
	return { '--length-ratio-of': of, '--length-ratio-to': to } as CSSProperties
}
