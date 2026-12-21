'use client'

import type { FormEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/button'
import {
	Dialog,
	DialogBody,
	DialogClose,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from '../../components/dialog'
import { Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { Stack } from '../../structure/stack'
import { useWysiwyg } from './context'
import { WysiwygActionButton } from './wysiwyg-action-button'
import { wysiwygActions, wysiwygMessages } from './wysiwyg-actions'

/**
 * Gives a URL of the link dialog its scheme, as the autolinks of a typed
 * address do. An email address, such as `a@example.com`, gets `mailto:`, and
 * each other URL with no scheme, such as `example.com`, gets `https://`. A
 * URL with a scheme, such as `http:`, and a relative URL that starts with
 * `/`, `#`, `?`, or `.`, stay as they are. A scheme has no period here, so a
 * host with a port, such as `example.com:8080`, is a web address. One to five
 * digits up to the end of the host are a port too, as in `localhost:3000`,
 * except after `tel:`.
 */
function withScheme(href: string): string {
	if (href === '' || /^(?:tel:|[a-z][a-z\d+-]*:(?!\d{1,5}(?:[/?#]|$))|[/#?.])/i.test(href))
		return href

	return /^[^\s/@]+@[^\s/@]+$/.test(href) ? `mailto:${href}` : `https://${href}`
}

/**
 * The link button of a {@link WysiwygToolbar}, and the dialog that it opens.
 * The dialog has a text field, a URL field, Cancel, Apply, and Remove link
 * while the selection is in a link. The link shortcut of the field opens the
 * same dialog. Each link button has its own dialog, and with more than one,
 * the shortcut opens the dialog of the last one that mounted. Where no link
 * can go, such as in a code block, the button is disabled, and the shortcut
 * goes to the browser.
 *
 * @remarks The button opens a dialog, so it has `aria-haspopup="dialog"` and
 * no `aria-pressed`. It shows the held-down fill while the caret is in a link.
 * The text field holds the selected text, or the text of the link at a caret,
 * and the URL field holds the URL of the link. The text field takes the focus
 * when it is empty, and the URL field takes it else. While the dialog is open,
 * the field marks that text, or the caret, as the focus is in the dialog. The
 * mark goes at the close. Apply sets the text and the link, and a selection
 * stays selected. At a caret outside a link, the text goes in at the caret.
 * With no text, the URL is the text. A new web address with no scheme gets
 * `https://`, and an email address gets `mailto:`. A relative URL stays as it
 * is. The browser does not check the URL field, so Apply takes each value
 * that the reader types. Apply and Remove link move the focus back to the
 * field. Escape, Cancel, and a press on the backdrop give the focus back
 * where it was as the dialog opened: in the field after the link shortcut or
 * a press of the button, and on the button after a key on it.
 * @internal
 */
export function WysiwygLinkButton() {
	const {
		fieldId,
		whenReady,
		canRun,
		registerLink,
		linkDraft,
		setLink,
		holdSelection,
		fieldFocused,
		focusField,
	} = useWysiwyg()

	const intl = useIntl()

	const [open, setOpen] = useState(false)

	// The text and the URL of the selection as the dialog opens. The selection
	// cannot change while the dialog is open.
	const [draft, setDraft] = useState({ text: '', href: '' })

	const textInput = useRef<HTMLInputElement>(null)

	const hrefInput = useRef<HTMLInputElement>(null)

	// Whether the field had the focus as the dialog opened. The link shortcut
	// and a press of the button keep it there, and a key on the button opens
	// the dialog with the focus on the button.
	const fromField = useRef(false)

	// The field, when the focus goes back to it at the close. Else the dialog
	// gives the focus back to the element that had it as the dialog opened.
	const returnFocus = useRef<HTMLElement | null>(null)

	// The dialog opens on the editor, so the draft holds the selection. A press
	// before the load can come where no link can go, and then opens no dialog.
	const show = useStableEvent(() => {
		if (!canRun('link')) return

		setDraft(linkDraft())

		fromField.current = fieldFocused()

		returnFocus.current = null

		setOpen(true)
	})

	useEffect(() => registerLink(show), [registerLink, show])

	// The field marks the selection while the dialog is open.
	useEffect(() => {
		if (!open) return

		holdSelection(true)

		return () => holdSelection(false)
	}, [open, holdSelection])

	// Closes the dialog. The focus goes back to the field after a change, or
	// when the field had it as the dialog opened. The field takes it at once,
	// with its selection, so the reader goes on typing at the selection.
	function close(changed: boolean) {
		if (changed || fromField.current) {
			focusField()

			returnFocus.current = document.getElementById(fieldId)
		}

		setOpen(false)
	}

	// The button opens the dialog, so the dialog asks only to close: on
	// Escape, Cancel, or a press on the backdrop.
	function handleOpenChange(next: boolean) {
		if (!next) close(false)
	}

	// Sets the text and the link, and closes the dialog.
	function change(href: string, text: string) {
		setLink(href, text)

		close(true)
	}

	function apply(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()

		const data = new FormData(event.currentTarget)

		const typed = String(data.get('href') ?? '').trim()

		// The URL of the link stays as it is, so a relative URL keeps no scheme.
		const href = typed === draft.href ? typed : withScheme(typed)

		// An empty URL on a selection with no link changes nothing.
		if (href !== '' || draft.href !== '') change(href, String(data.get('text') ?? ''))
		else close(true)
	}

	return (
		<>
			<WysiwygActionButton
				action="link"
				aria-haspopup="dialog"
				aria-expanded={open}
				onClick={() => whenReady(show)}
			/>
			<Dialog open={open} onOpenChange={handleOpenChange}>
				<DialogPanel
					width="sm"
					initialFocus={draft.text === '' ? textInput : hrefInput}
					returnFocusTo={returnFocus}
				>
					<DialogHeader>
						<DialogTitle>{intl.formatMessage(wysiwygActions.link.message)}</DialogTitle>
					</DialogHeader>
					<form data-slot="wysiwyg-link-form" className="contents" noValidate onSubmit={apply}>
						<DialogBody>
							<Stack gap="md">
								<Field>
									<Label>{intl.formatMessage(wysiwygMessages.linkText)}</Label>
									<Input ref={textInput} name="text" defaultValue={draft.text} autoComplete="off" />
								</Field>
								<Field>
									<Label>{intl.formatMessage(wysiwygMessages.linkUrl)}</Label>
									<Input
										ref={hrefInput}
										name="href"
										type="url"
										defaultValue={draft.href}
										autoComplete="off"
									/>
								</Field>
							</Stack>
						</DialogBody>
						<DialogFooter>
							{draft.href !== '' && (
								<Button type="button" variant="plain" onClick={() => change('', draft.text)}>
									{intl.formatMessage(wysiwygMessages.removeLink)}
								</Button>
							)}
							<DialogClose>
								<Button type="button" variant="plain">
									{intl.formatMessage(intlMessages.cancel)}
								</Button>
							</DialogClose>
							<Button type="submit">{intl.formatMessage(wysiwygMessages.apply)}</Button>
						</DialogFooter>
					</form>
				</DialogPanel>
			</Dialog>
		</>
	)
}
