'use client'

import { useMediaQuery } from '../../hooks/use-media-query'
import { PHONE_QUERY } from '../../utilities/media-query'

/**
 * Whether the panel of a picker, such as a `DatePicker` or a `ColorPicker`,
 * opens as a dialog in the middle of the screen: the `dialog` prop is on, and
 * the viewport is a phone ({@link PHONE_QUERY}).
 *
 * @internal
 */
export function useControlPickerDialog(dialog = true): boolean {
	const phone = useMediaQuery(PHONE_QUERY)

	return dialog && phone
}
