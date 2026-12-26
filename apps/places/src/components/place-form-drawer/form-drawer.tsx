'use client'

import type { ReactNode } from 'react'
import { RequestError } from 'shared/auth'
import { Button } from 'ui/button'
import {
	Drawer,
	DrawerBody,
	DrawerClose,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import type { FormProps, SubmitResult } from 'ui/modules/form'
import { Form, FormDraft, FormError, FormGuard, FormSubmit } from 'ui/modules/form'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'

/**
 * What the drawer says about a failed submit. A timed-out search for the typed
 * address gets its own words, because the platform's words for it name an
 * operation that the reader never started. A failure with no message gets
 * fixed words, because `Form` reads an empty issue as a success, and the
 * drawer would close and lose the entry.
 */
function failureMessage(error: unknown): string {
	if (error instanceof DOMException && error.name === 'TimeoutError') {
		return 'The address search did not answer. Try again.'
	}

	const message = error instanceof Error ? error.message : String(error)

	return message || 'The write did not complete. Try again.'
}

/** Props for {@link FormDrawer}. */
export type FormDrawerProps<V extends Record<string, unknown>> = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** What the panel calls itself. */
	title: string
	/** The record that the form writes to, under the title, where the form shows no field that names it. */
	subtitle?: string
	/** What the submit button says. */
	submit: string
	/** Whether the form changes a record on file, which colors the submit button. */
	editing: boolean
	/**
	 * A key that changes with the record that the form writes. A new key seeds
	 * the fields again, so a second edit does not keep the entry of the first.
	 */
	formKey: string
	/** The name of the draft that keeps the unsaved entry through a refresh. Each user and each record has its own. */
	draft: string
	defaultValues: V
	/**
	 * The field that shows the message of a refused write, for each `code` of
	 * Mimir that is about one field.
	 */
	refusedField?: Readonly<Record<string, keyof V & string>>
	validate: FormProps<V>['validate']
	/** The questions to a server about the fields, where a field has one. */
	checks?: FormProps<V>['checks']
	/**
	 * Writes the values. A result with field errors keeps the drawer open on
	 * those errors, and a rejection keeps it open with its message. Otherwise
	 * the drawer closes.
	 */
	onSubmit: (values: V) => Promise<SubmitResult<V> | undefined>
	/** Fires after a submit that saved closes the drawer. A submit that the reader left does not fire it. */
	onSaved?: () => void
	/** The fields, in the two columns of the body. */
	children: ReactNode
}

/**
 * The half-height drawer that a record form sits in: the title and the
 * close, the fields in two columns from `sm`, the message of a refused write,
 * and Cancel and the submit button. A close asks before it drops an entry, and
 * a refresh keeps the entry.
 *
 * The place form and the trip form are each one of these, so the two panels
 * answer the same corner, grow the same way, and say a refused write the same
 * way.
 */
export function FormDrawer<V extends Record<string, unknown>>({
	open,
	onOpenChange,
	title,
	subtitle,
	submit,
	editing,
	formKey,
	draft,
	defaultValues,
	refusedField,
	validate,
	checks,
	onSubmit,
	onSaved,
	children,
}: FormDrawerProps<V>) {
	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerPanel
				// Grown to the form, and stopping at the screen rather than short of it
				// (the second case `DrawerPanelProps.height` describes). Measured here: at a 700px
				// window `auto` held the panel at 595 while the fields came to 709, leaving
				// the review below the fold.
				//
				// The travel matters to a form for its own reason. A validation message
				// appearing under a field changes the panel's height, and a panel that
				// jumped would move the fields under the reader's cursor at the moment they
				// are being told to fix one.
				height="fit"
				aria-label={title}
			>
				<DrawerHeader closable>
					<div>
						<DrawerTitle>{title}</DrawerTitle>

						{subtitle === undefined ? null : (
							<Text tone="muted" className="truncate">
								{subtitle}
							</Text>
						)}
					</div>
				</DrawerHeader>

				<Form<V>
					// The drawer unmounts its children while closed, so the form re-seeds
					// from `defaultValues` on each open and a discarded entry never comes
					// back. Keyed on the open state as well, which covers the one case the
					// unmount misses: a reopen while the close is still animating out.
					key={`${String(open)}:${formKey}`}
					defaultValues={defaultValues}
					validate={validate}
					checks={checks}
					// Why a write failed is the issue of the field that `refusedField` gives,
					// else of the whole form. The route also refuses a write for reasons that
					// no field shows, such as an email that is not verified or a full list.
					// Without the message, a refused write only left the drawer open. The form
					// clears it on the next submit, and a new open mounts a new form with none.
					onSubmit={async (values) => {
						try {
							return await onSubmit(values)
						} catch (error) {
							const message = failureMessage(error)

							const field =
								error instanceof RequestError && error.code !== undefined
									? refusedField?.[error.code]
									: undefined

							return field === undefined
								? { formError: message }
								: { fieldErrors: { [field]: message } }
						}
					}}
					// Only a submit that nothing superseded settles, or writes its issue. A
					// submit that ends after the reader closed this form and opened another
					// one does not close the new form or show its message there.
					onSettled={(outcome) => {
						if (!outcome.ok || !open) return

						onOpenChange(false)

						onSaved?.()
					}}
				>
					<FormGuard />

					<FormDraft name={draft} />

					<DrawerBody>
						{/* Two columns from `sm`, which is what keeps the form short enough for
					    the panel to hold all of it: stacked, these fields run past any
					    screen and the reader scrolls to reach the button they are aiming
					    for. */}
						<Columns columns={{ initial: 1, sm: 2 }} gap="xl" align="start" className="pb-6">
							{children}

							<FormError className="sm:col-span-2" />
						</Columns>
					</DrawerBody>

					<DrawerFooter>
						<Flex gap="sm" justify="end" full>
							<DrawerClose>
								<Button type="button" variant="plain">
									Cancel
								</Button>
							</DrawerClose>

							<FormSubmit color={editing ? 'blue' : undefined}>{submit}</FormSubmit>
						</Flex>
					</DrawerFooter>
				</Form>
			</DrawerPanel>
		</Drawer>
	)
}
