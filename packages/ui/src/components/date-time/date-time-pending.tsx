import { k } from '../../recipes/kata/date-time'
import { Placeholder } from '../placeholder'

/**
 * The skeleton of a date text that waits for hydration. It holds `children` as
 * text that does not show. Thus the skeleton has about the size, the line
 * breaks, and the baseline of the text that replaces it. `DateTime`, the labels
 * of `Calendar`, and the value of `DatePicker` show it in the server render and
 * in the hydration render (§3.13).
 *
 * The text can be the text of `Intl`, such as the month label of `Calendar` in
 * the locale of the calendar. Another engine can write other text for it in the
 * hydration render. React then keeps the text of the server
 * (`suppressHydrationWarning`) and does not render the tree again. The text
 * only gives the skeleton its size, so the text of the server is correct.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @internal
 */
export function DateTimePending({ children }: { children: string }) {
	return (
		<Placeholder as="span" className={k.skeleton.text} suppressHydrationWarning>
			{children}
		</Placeholder>
	)
}
