'use client'

import type { ReactNode } from 'react'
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
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

/**
 * What the drawer says about a failed submit. A failure with no message gets
 * fixed words, because `Form` reads an empty issue as a success, and the
 * drawer would close and lose the entry.
 */
function failureMessage(error: unknown): string {
	const message = error instanceof Error ? error.message : String(error)

	return message || 'The write did not complete. Try again.'
}

/** Props for {@link FormDrawer}. */
export type FormDrawerProps<V extends Record<string, unknown>> = {
	/** Whether the drawer is open. A new open starts from `defaultValues`, or from the draft of the entry. */
	open: boolean
	/** Fires with `false` when the reader closes the drawer, or when a submit saved. */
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
	/** The values that the fields start with. */
	defaultValues: V
	/** The rules of the fields, as `Form` takes them. */
	validate: FormProps<V>['validate']
	/** The questions to a server about the fields, where a field has one. */
	checks?: FormProps<V>['checks']
	/** When the rules and the questions of the fields run, as `Form` takes it. */
	validateOn?: FormProps<V>['validateOn']
	/**
	 * Writes the values. A result with field errors keeps the drawer open on
	 * those errors, and a rejection keeps it open with its message. Otherwise
	 * the drawer closes.
	 */
	onSubmit: (values: V) => Promise<SubmitResult<V> | undefined>
	/**
	 * Fires when the rules of the fields refuse a submit. The form moves the focus
	 * to the first refused field, and a field that is not visible does not take it.
	 * A form that hides some of its fields shows them here.
	 */
	onInvalidSubmit?: FormProps<V>['onInvalidSubmit']
	/** Fires after a submit that saved closes the drawer. A submit that the reader left does not fire it. */
	onSaved?: () => void
	/** The fields, in the two columns of the body. */
	children: ReactNode
}

/**
 * The drawer that a record form sits in: the title and the close, the fields in
 * two columns from `sm`, and Cancel and the submit button.
 * The message of a refused write shows at the buttons, because the fields
 * scroll. A close asks before it drops an entry, and a refresh keeps the entry.
 *
 * Each record form of an app is one of these, such as the place form and the
 * trip form of Places. Thus the panels answer the same corner, grow the same
 * way, and say a refused write the same way.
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
	validate,
	checks,
	validateOn,
	onSubmit,
	onInvalidSubmit,
	onSaved,
	children,
}: FormDrawerProps<V>) {
	// Why a write failed is the issue of the whole form. The route refuses a write
	// for reasons that no field shows, such as an email that is not verified or a
	// full list. Without the message, a refused write only left the drawer open.
	// The form clears it on the next submit, and a new open mounts a new form with
	// none.
	const save = async (values: V) => {
		try {
			return await onSubmit(values)
		} catch (error) {
			return { formError: failureMessage(error) }
		}
	}

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerPanel
				// Grown to the form, and stopping at the screen rather than short of it
				// (the second case `DrawerPanelProps.height` describes). Measured on the place form: at a 700px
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
					validateOn={validateOn}
					onSubmit={save}
					onInvalidSubmit={onInvalidSubmit}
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
						{/* Two columns from `sm` make the form shorter, so the panel shows more of
					    it before the fields scroll. */}
						<Columns columns={{ initial: 1, sm: 2 }} gap="xl" align="start" className="pb-6">
							{children}
						</Columns>
					</DrawerBody>

					<DrawerFooter>
						<Stack gap="md" className="w-full">
							<FormError />

							<Flex gap="sm" justify="end" full>
								<DrawerClose>
									<Button type="button" variant="plain">
										Cancel
									</Button>
								</DrawerClose>

								<FormSubmit color={editing ? 'blue' : undefined}>{submit}</FormSubmit>
							</Flex>
						</Stack>
					</DrawerFooter>
				</Form>
			</DrawerPanel>
		</Drawer>
	)
}
