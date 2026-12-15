/**
 * The CSS width from which `clientWidth`, which rounds to whole px, reads
 * `width`. A box that is half a pixel narrower than `width` rounds up to it.
 * So a container query that starts at this width takes the same step as a
 * script that reads `clientWidth`.
 *
 * @internal
 */
export function clientWidthFrom(width: number): number {
	return width - 0.5
}
