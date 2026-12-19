import { k } from '../../recipes/kata/date-time'
import { Placeholder } from '../placeholder'

/** Props for {@link DateTimeText}. */
type DateTimeTextProps = {
	/** The text of `Intl` for the date. */
	children: string
	/** Whether the text waits for hydration, so the leaf shows its skeleton. */
	pending: boolean
}

/**
 * The text of a date in the server markup. `DateTime`, the labels of
 * `Calendar`, and the value of `DatePicker` put each text of `Intl` in it.
 *
 * The engine of the browser can write other text than the engine of the server
 * for one format, such as `at` between the day and the time in Safari. The leaf
 * takes `suppressHydrationWarning`, so React keeps the text of the server in
 * the hydration render and does not render the tree again (§3.13). Thus a unit
 * shows a text from the first paint only when the server writes the same date
 * as the browser. That text stays until the date or the format changes.
 *
 * A `pending` text waits for hydration: the leaf shows a skeleton that holds
 * the text as text that does not show. Thus the skeleton has about the size,
 * the line breaks, and the baseline of the text that replaces it.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @internal
 */
export function DateTimeText({ children, pending }: DateTimeTextProps) {
	if (pending) {
		return (
			<Placeholder as="span" className={k.skeleton.text} suppressHydrationWarning>
				{children}
			</Placeholder>
		)
	}

	return <span suppressHydrationWarning>{children}</span>
}
