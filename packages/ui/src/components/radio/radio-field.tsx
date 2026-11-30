'use client'

import type { ComponentProps } from 'react'
import { ToggleField } from '../../primitives/toggle/toggle-field'
import { ControlField } from '../control/control-field'

/** Props for {@link RadioField}: native `<div>` attributes plus an optional `htmlFor` to pin the generated id. */
export type RadioFieldProps = {
	/** Pins the generated control id instead of auto-generating one. */
	htmlFor?: string
} & ComponentProps<'div'>

/**
 * A field that pairs a Radio with its Label. Generates a scoped id and
 * broadcasts it through `ControlContext`; the inner Radio and Label auto-wire
 * without the consumer touching `id` / `htmlFor`. Pass `htmlFor` to pin the id.
 */
export function RadioField({ htmlFor, ...props }: RadioFieldProps) {
	return (
		<ControlField htmlFor={htmlFor}>
			<ToggleField {...props} />
		</ControlField>
	)
}
