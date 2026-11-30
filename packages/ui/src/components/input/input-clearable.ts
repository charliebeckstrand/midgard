/**
 * The options of a `clearable` feature prop (CONVENTIONS §4.9). Each control
 * that shows a clear button takes `clearable?: boolean | ClearableOptions`.
 */
export type ClearableOptions = {
	/**
	 * The accessible name of the clear button.
	 * @defaultValue The name that the control gives, such as `'Clear'`, in the language of the reader.
	 */
	label?: string
}
