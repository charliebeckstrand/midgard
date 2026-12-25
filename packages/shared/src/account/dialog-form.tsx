'use client'

import type { ReactNode } from 'react'
import { Button } from 'ui/button'
import {
	DialogBody,
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from 'ui/dialog'
import type { FormProps } from 'ui/modules/form'
import { Form, FormError, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

type DialogFormProps<T extends Record<string, unknown>> = Pick<
	FormProps<T>,
	'defaultValues' | 'validate'
> & {
	title: string
	description?: ReactNode
	/** Saves the values. The form shows the message of an error that it throws. */
	save: (values: T) => Promise<void>
	/** The label of the submit button. */
	submitLabel: string
	/** A button in place of Cancel, such as one that goes a step back. */
	back?: ReactNode
	/** The fields. */
	children: ReactNode
}

/**
 * The content of a `DialogPanel` of the account page: a title, the fields of
 * one form, and the buttons that save or cancel.
 *
 * @internal
 */
export function DialogForm<T extends Record<string, unknown>>({
	title,
	description,
	defaultValues,
	validate,
	save,
	submitLabel,
	back,
	children,
}: DialogFormProps<T>) {
	return (
		<>
			<DialogHeader>
				<DialogTitle>{title}</DialogTitle>
				{description && <DialogDescription>{description}</DialogDescription>}
			</DialogHeader>

			<Form<T>
				defaultValues={defaultValues}
				validate={validate}
				onSubmit={(values) =>
					save(values).then(
						() => undefined,
						(error: Error) => ({ formError: error.message }),
					)
				}
			>
				<DialogBody>
					<Stack gap="lg">
						<FormError />

						{children}
					</Stack>
				</DialogBody>

				<DialogFooter>
					{back ?? (
						<DialogClose>
							<Button type="button" variant="plain">
								Cancel
							</Button>
						</DialogClose>
					)}
					<FormSubmit color="blue">{submitLabel}</FormSubmit>
				</DialogFooter>
			</Form>
		</>
	)
}
