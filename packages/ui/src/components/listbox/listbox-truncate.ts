/**
 * The options of a `truncate` feature prop (CONVENTIONS §4.9): the options of
 * a control whose value text truncates when it overflows.
 */
export type TruncateOptions = {
	/**
	 * Shows the whole value in a hover tooltip while the control truncates it.
	 * The tooltip does not open while the panel of the control is open. A touch
	 * press does not open it, as with any hover tooltip.
	 * @defaultValue false
	 */
	tooltip?: boolean
}
