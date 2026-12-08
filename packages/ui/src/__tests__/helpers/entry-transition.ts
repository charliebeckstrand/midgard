/**
 * Readers of the CSS entry classes of the marks (`k.entry`), so a test can
 * hold the timing of each class equal to the timing of its reveal.
 */

/** The CSS curve of each named ease of Framer Motion that a mark reveal takes. */
const CURVE: Record<string, string> = {
	easeOut: 'cubic-bezier(0,0,0.58,1)',
	easeInOut: 'cubic-bezier(0.42,0,0.58,1)',
}

/** The timing of a mark reveal: its duration and its delay in seconds, and its named ease. */
export type Timing = { duration: number; ease: string; delay?: number }

/** The delay of a mark that waits, which the mark gives as `--mark-delay`. */
export const STAGGER = 'var(--mark-delay,0s)'

/** Each `<property>_<timing>` part of the `transition` class of `classes`. */
export function transitionParts(classes: string | readonly string[]): string[][] {
	const list =
		typeof classes === 'string' ? classes.split(' ') : classes.flatMap((name) => name.split(' '))

	const transition = list.find((name) => name.includes(':[transition:'))

	const value = transition?.slice(transition.indexOf('[transition:') + 12, -1) ?? ''

	// A comma between two properties comes before a name, and a comma in a curve before a number.
	return value.split(/,(?=[a-z])/).map((part) => part.split('_'))
}

/** The property of each transition in the `transition` class of `classes`. */
export function cssProperties(classes: string | readonly string[]): string[] {
	return transitionParts(classes).map(([property = '']) => property)
}

/** The timing of each property in the `transition` class of `classes`, with no `--mark-delay`. */
export function cssTimings(classes: string | readonly string[]): string[] {
	return transitionParts(classes).map(([, ...timing]) =>
		timing.filter((part) => part !== STAGGER).join(' '),
	)
}

/** The CSS timing of a Motion timing: its duration, its curve, and its delay. */
export function motionTiming({ duration, ease, delay }: Timing): string {
	const parts = [`${duration * 1000}ms`, CURVE[ease]]

	if (delay) parts.push(`${delay * 1000}ms`)

	return parts.join(' ')
}
