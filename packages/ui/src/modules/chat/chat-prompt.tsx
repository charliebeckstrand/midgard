'use client'

import { ArrowUp, Paperclip, Square } from 'lucide-react'
import type { ChangeEvent, ReactNode, Ref } from 'react'
import { memo, useCallback, useLayoutEffect, useRef } from 'react'
import { BadgeRemovable, BadgeRemovableGroup } from '../../components/badge'
import { Control } from '../../components/control'
import { ControlContext } from '../../components/control/context'
import { useFileUploadHandlers } from '../../components/file-upload/use-file-upload-handlers'
import { IconButton } from '../../components/icon-button'
import { Textarea } from '../../components/textarea'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/chat-prompt'
import { hasContent } from '../../utilities/children'
import { keyByOccurrence } from '../../utilities/key-by-occurrence'
import { resolveOption } from '../../utilities/resolve-option'
import { Wysiwyg, WysiwygToolbar } from '../wysiwyg'
import type { WysiwygAction, WysiwygHandle } from '../wysiwyg/types'
import { WYSIWYG_ACTIONS, wysiwygActions } from '../wysiwyg/wysiwyg-actions'
import { ChatPromptPicker } from './chat-prompt-picker'
import type { ChatCitation } from './engine/chat-content/types'
import { canSubmitDraft } from './engine/chat-draft/content'
import type { ChatPromptSource } from './types'
import { useChatPromptField } from './use-chat-prompt-field'

const messages = defineMessages({
	placeholder: {
		id: 'ui.chat.placeholder',
		defaultMessage: 'Ask anything',
		description: 'The hint text of the empty field where the reader writes a chat message.',
	},
	prompt: {
		id: 'ui.chat.prompt',
		defaultMessage: 'Message',
		description: 'The name of the field where the reader writes a chat message.',
	},
	attach: {
		id: 'ui.chat.attach',
		defaultMessage: 'Add attachment',
		description:
			'The name of the button that opens a file picker to attach files to a chat message.',
	},
	stop: {
		id: 'ui.chat.stop',
		defaultMessage: 'Stop generating',
		description: 'The name of the button that stops the reply that the assistant writes.',
	},
	send: {
		id: 'ui.chat.send',
		defaultMessage: 'Send message',
		description: 'The name of the button that sends a chat message.',
	},
})

/** The options that `wysiwyg` gives as `true`: each action but the heading levels. */
const WYSIWYG_DEFAULTS: Required<ChatPromptWysiwygOptions> = {
	actions: WYSIWYG_ACTIONS.filter((action) => wysiwygActions[action].level === undefined),
}

/** The object form of the `wysiwyg` prop of a ChatPrompt. */
export type ChatPromptWysiwygOptions = {
	/**
	 * The buttons of the formatting toolbar, in the order given. A chat message
	 * rarely has a heading, so the default has no heading level. Add `heading1`,
	 * `heading2`, or `heading3` to the list to show it.
	 * @defaultValue Each {@link WysiwygAction} but the heading levels, in the order of `WysiwygToolbar`.
	 */
	actions?: readonly WysiwygAction[]
}

/** The attachments of a {@link ChatPrompt}. */
export type ChatPromptAttachmentsOptions = {
	/**
	 * Selected attachments to surface as chips below the field. Each chip gains a
	 * remove button when `onRemove` is provided.
	 * An attachment makes the draft sendable with no text. With
	 * {@link useChatDraft}, give the same list to its `attachments` option, or
	 * its `submit` ignores a draft with no text.
	 */
	value?: readonly File[]
	/**
	 * Accepted attachment types (e.g. `".pdf,.csv"`). The file picker shows
	 * them, and a pick, a paste, or a drop gives only the files that match to
	 * `onAttach`. A live region names each refused file.
	 */
	accept?: string
	/**
	 * Fires when the user attaches files: by the paperclip button, by a paste
	 * in the field, or by a drop on the composer. It gets the files that match
	 * `accept`. The paperclip button renders, and a paste or a drop takes
	 * files, only when this is provided.
	 */
	onAttach?: (files: File[]) => void
	/**
	 * Fires when the user clicks the remove button of an attachment, with the
	 * index of that attachment. The textarea then takes the focus (WCAG 2.4.3).
	 */
	onRemove?: (index: number) => void
}

/**
 * The attachments of a composer that takes none. The React Compiler reads an
 * object literal in the body as a value that a call can change. This module
 * constant lets it keep the manual memos of `ChatPrompt`.
 */
const NO_ATTACHMENTS: ChatPromptAttachmentsOptions = {}

/** Props for {@link ChatPrompt}. */
export type ChatPromptProps = {
	/**
	 * Controlled value of the textarea.
	 *
	 * @remarks Deliberately controlled-only: unlike the rest of the library's
	 * value controls there is no `defaultValue` arm. {@link useChatDraft} owns the
	 * draft (value, clear, submit, `canSubmit`), and an internal copy here would be
	 * a second source of truth. Pair the two.
	 */
	value: string
	/**
	 * The citations of `value`: phrases that the app or a picker constructed,
	 * such as a dataset that scopes the question. {@link useChatDraft} holds
	 * them beside the value.
	 *
	 * @remarks
	 * The composer moves each citation across a change of the text, and reads
	 * the caret to find where the change is. A change that touches a citation
	 * dissolves it, and its text stays as prose. A Backspace at the end of a
	 * citation deletes one character, and the picker of its source opens again
	 * with the rest of the label as the query. A Delete at the start of a
	 * citation deletes all of it, as it came in as one choice. No change of the
	 * text makes a citation, so a pasted or typed `@name` is prose. An undo or a
	 * redo of the browser brings back the citations of the draft that it goes to.
	 *
	 * While {@link ChatPromptProps.wysiwyg} is on, the field marks each citation,
	 * and the keys above act as in the textarea.
	 * @defaultValue []
	 */
	citations?: readonly ChatCitation[]
	/**
	 * Fires when the user types, with the next value and the citations of that
	 * value.
	 */
	onValueChange: (value: string, citations: readonly ChatCitation[]) => void
	/**
	 * The sources that a trigger character opens a picker over, such as `@` for
	 * datasets and `/` for commands. A choice puts a citation in the draft, and
	 * `onValueChange` gives it.
	 *
	 * @remarks
	 * A trigger counts at the start of the draft or after whitespace, and the
	 * text from the trigger to the caret is the query. The picker sits over the
	 * composer. ArrowUp and ArrowDown move the highlight, Enter or Tab chooses,
	 * and Escape closes the picker until the next edit. While the list loads,
	 * Enter and Tab do nothing: no key chooses an item of the last query, Enter
	 * does not send, and Tab does not move the focus. The field keeps the
	 * focus, and the options are its active descendant.
	 *
	 * Hoist the list out of the render, as a module constant or a `useMemo`.
	 *
	 * While {@link ChatPromptProps.wysiwyg} is on, the query is the plain text of
	 * the block of the caret, so it holds no Markdown syntax. A choice is one
	 * step of the undo history of the field.
	 */
	sources?: readonly ChatPromptSource[]
	/** Fires when the user submits (Enter without Shift, or the send button). */
	onSubmit: () => void
	/**
	 * Fires when the user presses the stop button of a streaming response. Enter
	 * does not stop the response.
	 */
	onStop?: () => void
	/**
	 * Renders the send button as a stop button that calls `onStop`.
	 *
	 * @defaultValue false
	 */
	streaming?: boolean
	/**
	 * The hint text that the empty textarea shows. It is not an accessible name.
	 * @defaultValue `'Ask anything'`, in the language of the reader.
	 */
	placeholder?: string
	/**
	 * The minimum height of the textarea, in lines. The textarea grows with its
	 * content past this height.
	 * @defaultValue 2
	 */
	rows?: number
	/**
	 * Shows the formatting of the draft in the field, in place of its Markdown
	 * syntax, with a formatting toolbar above the field. `true` shows each
	 * action but the heading levels, and `{ actions }` selects them. The value stays a
	 * Markdown string.
	 *
	 * @remarks The field is a {@link Wysiwyg}. Enter sends, and Shift+Enter
	 * starts a new block, continues a list, or adds a line to a code block. On an
	 * empty last line of a code block, Shift+Enter leaves the block. A press
	 * on a toolbar button keeps the focus in the field. The editor loads after
	 * the mount, and until then the field shows the draft as text.
	 *
	 * While it is on, the field keeps the citations of the draft as marks.
	 * @defaultValue false
	 */
	wysiwyg?: boolean | ChatPromptWysiwygOptions
	/**
	 * A row above the field, such as a status that says that the draft edits a
	 * sent message, or that a reply streams, with its controls. Render it only
	 * while its status holds: empty content, such as `null`, `false`, or `''`,
	 * renders no row.
	 * Content that unmounts while the focus is in it,
	 * such as after a press of its Cancel button, gives the focus to the
	 * textarea (WCAG 2.4.3). A form control in the row is not part of the
	 * `Control` of the field: it gets its own id, and it takes no `disabled`,
	 * `size`, or `variant` from the composer.
	 */
	toolbar?: ReactNode
	/**
	 * Fires on Escape in the textarea while no picker is open, such as to cancel
	 * an edit. The press is consumed, so an enclosing dialog does not close on it.
	 */
	onEscape?: () => void
	/**
	 * Makes send inert without disabling the textarea. The send button is
	 * `aria-disabled` and stays focusable, as it is for an empty draft.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * The attachments of the draft: the chips below the field, and the paperclip
	 * button, the paste, and the drop that add files.
	 */
	attachments?: ChatPromptAttachmentsOptions
	/**
	 * Extra controls, such as a model picker or a slash-command trigger. They
	 * render at the start of the action row, before the paperclip and send.
	 */
	actions?: ReactNode
	className?: string
	/**
	 * Ref to the field, such as to focus the composer imperatively: the
	 * textarea, or the {@link WysiwygHandle} while `wysiwyg` is on.
	 */
	ref?: Ref<HTMLTextAreaElement | WysiwygHandle<ChatCitation>>
	/**
	 * Accessible name for the composer. A placeholder is not an accessible name;
	 * the textarea defaults to `"Message"` when neither this nor
	 * `aria-labelledby` is supplied (WCAG 3.3.2 / 4.1.2). Pass `aria-labelledby`
	 * instead to point at a visible label.
	 * @defaultValue `'Message'`, in the language of the reader.
	 */
	'aria-label'?: string
	/** Points at a visible label for the composer, in place of `aria-label`. */
	'aria-labelledby'?: string
	/**
	 * Points at text that describes the composer, such as the status in the
	 * `toolbar`, so a reader who focuses the field hears it.
	 */
	'aria-describedby'?: string
}

/**
 * Auto-resizing chat composer built on Textarea, or on Wysiwyg with
 * `wysiwyg`, and wrapped in a `<Control>` so the field carries an inherent,
 * stable id. Submits on Enter (Shift+Enter for
 * newlines), and toggles its send button to a stop control while `streaming`.
 * While `streaming`, Enter does nothing, and the draft stays. A reader who
 * presses Enter asks to send, so the key does not stop a reply that the
 * reader cannot get back. Only the stop button calls `onStop`. It offers a
 * paperclip file picker when `attachments.onAttach` is provided, and surfaces
 * `attachments.value` as removable chips below the field. With `onAttach`, a paste
 * of files in the field and a drop of files on the composer also attach them.
 * While files are dragged over the composer, its frame takes the edge and the
 * fill of a drop target, as `FileUpload` does. The action row (extra
 * `actions`, the paperclip, and send or stop) sits below the textarea, at the
 * inline end of the row.
 *
 * A `toolbar` renders above the field. Escape in the textarea calls
 * `onEscape`, unless an open picker takes the key first.
 *
 * The draft can send when it holds text or an attachment, so a file with no
 * text sends.
 *
 * A send button that cannot send, such as for an empty draft, is
 * `aria-disabled` and ignores the press. It is not natively disabled, so it
 * keeps the focus when a send or a stop empties the draft.
 */
export function ChatPrompt({
	value,
	citations = [],
	onValueChange,
	sources,
	onSubmit,
	onStop,
	streaming = false,
	toolbar,
	onEscape,
	placeholder,
	rows = 2,
	wysiwyg = false,
	disabled,
	attachments,
	actions,
	className,
	ref,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
}: ChatPromptProps) {
	const intl = useIntl()

	const { value: files, accept, onAttach, onRemove } = attachments ?? NO_ATTACHMENTS

	const canSubmit = !disabled && canSubmitDraft(value, files)

	const attach = useStableEvent((picked: File[]) => onAttach?.(picked))

	// The paperclip, a paste, and a drop take files through one path, and each
	// one checks them against `accept`. Without `onAttach`, the composer takes no
	// file, and a drop or a paste of a file does what the browser does.
	const upload = useFileUploadHandlers({ accept, onAccept: attach, disabled: !onAttach })

	const submit = useStableEvent(() => onSubmit())

	const stop = useStableEvent(() => onStop?.())

	// While a reply streams, Enter keeps the draft for after the reply.
	const send = useCallback(() => {
		if (!streaming && canSubmit) onSubmit()
	}, [streaming, canSubmit, onSubmit])

	const wysiwygOptions = resolveOption(wysiwyg, WYSIWYG_DEFAULTS)

	const field = useChatPromptField({
		formatted: wysiwygOptions !== null,
		value,
		citations,
		sources,
		onValueChange,
		onEnter: send,
		onEscape,
		ref,
	})

	const { picker, focus: focusField } = field

	// The composer always gets an accessible name (WCAG 3.3.2 / 4.1.2):
	// aria-labelledby wins over aria-label; falls back to 'Message'.
	const labelProps = ariaLabelledBy
		? { 'aria-labelledby': ariaLabelledBy }
		: { 'aria-label': ariaLabel ?? intl.formatMessage(messages.prompt) }

	// A textbox cannot take the `combobox` role, so it names its popup with the attributes that a textbox takes.
	const pickerProps = sources
		? {
				'aria-autocomplete': 'list' as const,
				'aria-haspopup': 'listbox' as const,
				'aria-controls': picker.open ? picker.listId : undefined,
			}
		: undefined

	// The row below the field: the extra actions, the paperclip, and send or stop.
	// The paperclip and send are memoized, and they take stable events, so a key
	// in the field does not render them again.
	const actionRow = (
		<>
			{actions}
			{onAttach && (
				<ChatPromptAttach
					accept={accept}
					inputRef={upload.inputRef}
					openPicker={upload.openPicker}
					onChange={upload.handleChange}
				/>
			)}
			<ChatPromptSend streaming={streaming} canSubmit={canSubmit} onSubmit={submit} onStop={stop} />
		</>
	)

	// The props that both fields take. Each field sets only what differs.
	const fieldProps = {
		value,
		...pickerProps,
		rows,
		placeholder: placeholder ?? intl.formatMessage(messages.placeholder),
		...labelProps,
		'aria-describedby': ariaDescribedBy,
		className: 'max-h-64',
		actions: actionRow,
	}

	// A drag and a paste are pointer and clipboard routes. The paperclip is the
	// route of the keyboard, so the drop target is no control. FileUpload wires
	// its zone the same way.
	const dropProps = {
		'data-drag-over': dataAttr(upload.dragOver),
		onDragEnter: upload.handleDragEnter,
		onDragOver: upload.handleDragOver,
		onDragLeave: upload.handleDragLeave,
		onDrop: upload.handleDrop,
		onPasteCapture: upload.handlePaste,
	}

	return (
		// The drop target wraps the Control, so the parts of the Control keep their
		// gaps. A paste in the field reaches it in the capture phase, before the
		// field pastes.
		<div data-slot="chat-prompt-drop" {...dropProps} className={cn(k().drop, className)}>
			{/* Control supplies the stable id the field resolves through useControlProps. */}
			<Control>
				{/* `editing && …` gives `false`, which renders nothing, so it is no toolbar. */}
				{hasContent(toolbar) && (
					<ChatPromptToolbar onUnmountWithFocus={focusField}>{toolbar}</ChatPromptToolbar>
				)}
				{wysiwygOptions ? (
					<Wysiwyg {...fieldProps} {...field.wysiwyg} enterKeyHint="send">
						<WysiwygToolbar actions={wysiwygOptions.actions} />
					</Wysiwyg>
				) : (
					<Textarea data-slot="chat-prompt" {...fieldProps} {...field.textarea} resize="auto" />
				)}
				{files && files.length > 0 && (
					// A list, so assistive tech reads the count of the attachments. The
					// group caps the hit areas of the remove buttons of two rows.
					<BadgeRemovableGroup data-slot="chat-prompt-attachments" className="mt-2">
						{/* The consumer owns the list, and it can hold one file two times, such
					    as when the user picks the same file again. The name, the date, and
					    the size do not make a unique key, so a repeat gets its occurrence. */}
						{keyByOccurrence(
							files.map((file) => `${file.name}-${file.lastModified}-${file.size}`),
						).map(({ key }, index) => {
							const file = files[index]

							if (file === undefined) return null

							return (
								<BadgeRemovable
									key={key}
									role="listitem"
									label={file.name}
									onRemove={
										onRemove &&
										(() => {
											onRemove(index)

											// Returns focus to the field after chip removal (WCAG 2.4.3).
											focusField()
										})
									}
								/>
							)
						})}
					</BadgeRemovableGroup>
				)}
				{sources && (
					<ChatPromptPicker
						open={picker.open}
						listId={picker.listId}
						listRef={picker.listRef}
						source={picker.source}
						items={picker.items}
						status={picker.status}
						statusText={picker.statusText}
						elementRef={picker.elementRef}
						onDismiss={picker.dismiss}
						onChoose={picker.choose}
					/>
				)}
			</Control>
		</div>
	)
}

/** Props for {@link ChatPromptAttach}. @internal */
type ChatPromptAttachProps = {
	accept: string | undefined
	/** The ref of the file input, from the upload handlers of the composer. */
	inputRef: Ref<HTMLInputElement>
	openPicker: () => void
	onChange: (event: ChangeEvent<HTMLInputElement>) => void
}

/**
 * The paperclip button of {@link ChatPrompt} and its file input. It is
 * memoized, so a key in the field does not render it again.
 *
 * @internal
 */
const ChatPromptAttach = memo(function ChatPromptAttach({
	accept,
	inputRef,
	openPicker,
	onChange,
}: ChatPromptAttachProps) {
	const intl = useIntl()

	return (
		<>
			{/* Sibling of the button, not nested inside it: a focusable
			    `<input>` inside an interactive control produces
			    nested-interactive markup. The Button is the one control.
			    The input is `hidden`, so browse mode does not read a
			    second "Add attachment", and `click()` still opens the picker. */}
			<input ref={inputRef} type="file" accept={accept} multiple onChange={onChange} hidden />
			<IconButton
				variant="plain"
				aria-label={intl.formatMessage(messages.attach)}
				icon={Paperclip}
				onClick={openPicker}
			/>
		</>
	)
})

/** Props for {@link ChatPromptSend}. @internal */
type ChatPromptSendProps = {
	streaming: boolean
	canSubmit: boolean
	onSubmit: () => void
	onStop: () => void
}

/**
 * The send button of {@link ChatPrompt}, or its stop button while a reply
 * streams. It is memoized, so a key in the field renders it again only when
 * the draft becomes empty or not empty.
 *
 * @internal
 */
const ChatPromptSend = memo(function ChatPromptSend({
	streaming,
	canSubmit,
	onSubmit,
	onStop,
}: ChatPromptSendProps) {
	const intl = useIntl()

	return streaming ? (
		<IconButton
			variant="solid"
			color="blue"
			aria-label={intl.formatMessage(messages.stop)}
			icon={Square}
			onClick={onStop}
		/>
	) : (
		// One node holds the stop and the send button, so the button that has the
		// focus turns into send when the stream ends. A native `disabled` drops
		// the focus to the body, so send is `aria-disabled` and ignores the press.
		<IconButton
			variant="solid"
			color="blue"
			aria-label={intl.formatMessage(messages.send)}
			aria-disabled={ariaAttr(!canSubmit)}
			icon={ArrowUp}
			data-disabled={dataAttr(!canSubmit)}
			onClick={() => canSubmit && onSubmit()}
		/>
	)
})

/**
 * The row of the `toolbar` of {@link ChatPrompt}. The cleanup of a layout
 * effect runs before React removes the row, so it still finds the focus in it,
 * and it gives the focus to the textarea. The row is out of the `Control` of
 * the field, so a form control in it does not take the id of the textarea.
 *
 * @internal
 */
function ChatPromptToolbar({
	onUnmountWithFocus,
	children,
}: {
	onUnmountWithFocus: () => void
	children: ReactNode
}) {
	const rowRef = useRef<HTMLDivElement>(null)

	useLayoutEffect(() => {
		const row = rowRef.current

		return () => {
			if (row?.contains(row.ownerDocument.activeElement)) onUnmountWithFocus()
		}
	}, [onUnmountWithFocus])

	return (
		<div ref={rowRef} data-slot="chat-prompt-toolbar" className={k().toolbar}>
			{/* The `Control` of the composer gives its id to the textarea alone. */}
			<ControlContext value={undefined}>{children}</ControlContext>
		</div>
	)
}
