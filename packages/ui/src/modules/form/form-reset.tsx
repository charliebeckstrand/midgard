'use client'

import type { MouseEvent } from 'react'
import type { ButtonProps } from '../../components/button'
import { Button } from '../../components/button'
import { ariaAttr } from '../../core/aria-attr'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useFormError, useFormStatus } from '../../primitives/form/context'

/** Props for {@link FormReset}: the props of a `Button`, with no `href` and no `type`. */
export type FormResetProps = Omit<ButtonProps & { href?: never }, 'href' | 'type'>

/**
 * The reset button of a `Form`. It sets each field back to its default value,
 * or to the value that the last submit saved. It also clears the errors and the touched marks.
 *
 * @remarks
 * While each field holds that value and the form has no issue, a reset
 * changes no field value and clears no issue of the form. The button is then
 * `aria-disabled`, and a click does nothing. An issue of a field or of the whole
 * form makes the button active, because the reset clears it. An entry that a
 * control refuses and holds itself, such as in a `TagInput`, does not. The button
 * stays enabled, so it keeps the focus after the reset that it starts. While a
 * submit runs, the form locks its parts, and the button is inert as each
 * `Button` is.
 * Outside a `Form`, it is a plain reset button.
 */
export function FormReset({ onClick, ...props }: FormResetProps) {
	const status = useFormStatus()

	const formError = useFormError()

	const clean = status !== undefined && !status.dirty && status.valid && formError === null

	// A click on a clean form does not reset it. The consumer handler runs first.
	const handleClick = composeEventHandlers(onClick, (event: MouseEvent<HTMLButtonElement>) => {
		if (clean) event.preventDefault()
	})

	return (
		<Button
			data-slot="form-reset"
			{...props}
			onClick={handleClick}
			aria-disabled={ariaAttr(clean)}
			data-disabled={dataAttr(clean)}
			type="reset"
		/>
	)
}
