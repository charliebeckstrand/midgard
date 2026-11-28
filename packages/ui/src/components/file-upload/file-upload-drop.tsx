'use client'

import { Upload } from 'lucide-react'
import {
	type ChangeEvent,
	type DragEvent,
	type HTMLAttributes,
	type ReactNode,
	type RefObject,
	useEffect,
	useId,
	useRef,
} from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { invalidAttrs } from '../../core/invalid-attrs'
import { joinAriaIds } from '../../hooks/use-aria-ids'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTruncation } from '../../hooks/use-truncation'
import { IntlMessage } from '../../primitives/intl'
import { useIntl } from '../../primitives/intl/use-intl'
import { k } from '../../recipes/kata/file-upload'
import { focusFromInput } from '../../utilities/last-input'
import { Button } from '../button'
import { lockedProps } from '../button/button-constants'
import { Icon } from '../icon'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'
import { FileUploadHiddenInput } from './file-upload-hidden-input'
import { fileUploadMessages } from './file-upload-messages'
import { formatFileNames, selectionSummary, triggerLabel } from './file-upload-utilities'
import type { FileUploadSharedProps } from './types'
import { splitProps, useFileUploadState } from './use-file-upload-state'

/**
 * Props for {@link FileUploadDrop}: the shared accept and limit rules, plus the
 * prompt the empty zone shows. The zone takes the rest: a `<button>` while it
 * is empty, or else a `<div>`. `defaultValue` holds files.
 */
export type FileUploadDropProps = Omit<HTMLAttributes<HTMLElement>, 'defaultValue'> &
	FileUploadSharedProps & {
		/**
		 * Replaces the built-in icon-and-prompt inside the empty zone, and names the
		 * hidden input. The zone keeps its own height; set another through
		 * `className`, as `<SignaturePad>` does. The empty zone is a `<button>`, so
		 * the children must be phrasing content with no interactive element.
		 */
		children?: ReactNode
	}

/**
 * The empty dropzone's icon and prompt, or the caller's `children` in its place.
 * The prompt names the gesture of the primary pointer: "click" for a fine
 * pointer, and "tap" for a coarse pointer. The CSS `pointer` media feature picks
 * the text, so the first paint shows the correct text. The hidden text is
 * `display: none`, so assistive technology reads only the text that shows.
 */
function dropPrompt(children: ReactNode) {
	return (
		children ?? (
			<>
				<Icon icon={Upload} size="lg" className={k.icon} />
				<span className={cn('block pointer-coarse:hidden', k.label)}>
					<IntlMessage message={fileUploadMessages.dropClick} />
				</span>
				<span className={cn('hidden pointer-coarse:block', k.label)}>
					<IntlMessage message={fileUploadMessages.dropTap} />
				</span>
			</>
		)
	)
}

/** Props for {@link DropSelection}. @internal */
type DropSelectionProps = {
	files: File[]
	multiple?: boolean
	disabled?: boolean
	/** Makes the overlay and the clear button inert, as {@link lockedProps} do. */
	readOnly?: boolean
	/** The id of the enclosing Field Label. With it, the overlay takes the Label and the selection text as its name. */
	labelledBy?: string
	/** The ids of the Description and the Message of the enclosing Field. */
	describedBy?: string
	/** Marks the overlay invalid, from the error state of the enclosing Field or the bound Form field. */
	invalid?: boolean
	/** Forces the tooltip open for the multi-file summary (see {@link FileUploadRenderState.showTooltip}). */
	alwaysTooltip: boolean
	/** Takes the overlay trigger, so that focus can move to it after the swap. */
	overlayRef: RefObject<HTMLButtonElement | null>
	/** Re-opens the picker; also fired by clicking the dropzone overlay. */
	onPick: () => void
	onClear: () => void
}

/**
 * The `drop` variant's filled state: a full-area overlay trigger to re-pick,
 * the selection label, and a clear button. The overlay is a sibling of the
 * clear button, never its parent, which would nest interactive controls. The
 * label paints above it but stays `pointer-events-none`, so a click anywhere
 * but the clear button re-opens the picker. The label truncates to one line. The overlay, as
 * the tooltip trigger, reveals the full name(s) on hover or focus. That happens
 * when the multi-file summary hides them, or a single name is clipped.
 *
 * @internal
 */
function DropSelection({
	files,
	multiple,
	disabled,
	readOnly,
	labelledBy,
	describedBy,
	invalid,
	alwaysTooltip,
	overlayRef,
	onPick,
	onClear,
}: DropSelectionProps) {
	// The label ignores the pointer, so the overlay under it arms the measure.
	const [labelRef, truncated] = useTruncation<HTMLDivElement>({ armRef: overlayRef })

	const textId = useId()

	const intl = useIntl()

	const text = selectionSummary(intl, files, multiple) ?? ''

	return (
		<>
			<Tooltip disabled={!alwaysTooltip && !truncated}>
				<TooltipTrigger>
					<button
						ref={overlayRef}
						type="button"
						aria-label={intl.formatMessage(fileUploadMessages.selectDifferent)}
						// A Field Label wins over `aria-label`, so the name is the Label
						// and then the selection text.
						aria-labelledby={labelledBy ? `${labelledBy} ${textId}` : undefined}
						// Only a description that exists goes on, because the tooltip yields
						// its own description to a key that the overlay writes, also an empty one.
						{...(describedBy && { 'aria-describedby': describedBy })}
						disabled={disabled}
						{...invalidAttrs(invalid)}
						onClick={onPick}
						className={cn(k.overlay)}
						{...(readOnly && lockedProps)}
					/>
				</TooltipTrigger>
				<TooltipContent>{formatFileNames(files)}</TooltipContent>
			</Tooltip>
			{/* Above the overlay so it reads, but click-transparent so the overlay
			    still catches the pick anywhere the text sits. */}
			<div
				ref={labelRef}
				id={textId}
				className={cn(k.label, 'pointer-events-none relative z-10 w-full truncate text-center')}
			>
				{text}
			</div>
			<Button
				type="button"
				variant="soft"
				color="red"
				disabled={disabled}
				onClick={onClear}
				className="relative z-10"
				{...(readOnly && lockedProps)}
			>
				{intl.formatMessage(fileUploadMessages.clear, { count: files.length })}
			</Button>
		</>
	)
}

/**
 * Drag-and-drop file zone over a hidden `<input type="file">`. Files drop onto
 * it or a click opens the picker, and it mirrors enclosing `<Control>` /
 * `<Field>` invalid and required state onto the real input.
 *
 * @remarks
 * The visually-hidden input is the real control. It takes the id, `required`,
 * and `aria-describedby` of the enclosing `<Control>` / `<Field>`. The empty
 * zone and the overlay also take the `aria-describedby`, so the Description
 * and the error Message reach the focus, and they show the error state of
 * the Field. In a Field with a Label, the name of the empty zone is the Label
 * and then the prompt, and the name of the overlay is the Label and then the
 * selection text, through `aria-labelledby`. With no Label, the empty zone
 * takes its name from its content, and the overlay keeps the name "Choose a
 * different file". The accepted files of a selection are announced to a live
 * region (WCAG 4.1.3), and so are the refused files when there is no `onReject`. Selection state, drag highlighting, and `maxSize` / `maxCount`
 * filtering live in {@link useFileUploadHandlers}.
 *
 * The prompt of the empty zone names the gesture of the primary pointer. It
 * says "click to browse" for a mouse or a pen, and "tap to browse" for a touch
 * screen. CSS picks the text, so the first paint shows the correct text.
 *
 * Once a selection exists the zone shows the file name and a clear button
 * under it. A `multiple` selection past one shows an "x files selected"
 * summary instead. The label truncates to one line and reveals the full name
 * or names in a tooltip. The zone stays clickable, focusable, and keyboard-operable, so
 * another file can be selected without clearing first.
 *
 * The swap between the empty and the filled state replaces the focusable
 * control. When focus is in the zone at a pick, a drop, or a clear, it moves
 * to the control that replaces it (WCAG 2.4.3).
 *
 * It stands a fixed height and takes another through `className`, the way
 * `<SignaturePad>` does.
 *
 * @see {@link FileUploadInput} · {@link FileUploadButton}
 * @see {@link useFileUploadHandlers}
 */
export function FileUploadDrop(allProps: FileUploadDropProps) {
	const intl = useIntl()

	const { shared, rest } = splitProps(allProps)

	// The type names the element-agnostic base, so the spread carries no `ref`.
	const {
		className,
		children,
		id,
		onDragOver,
		onDragEnter,
		onDragLeave,
		onDrop,
		...props
	}: Omit<HTMLAttributes<HTMLElement>, 'defaultValue'> & { children?: ReactNode } = rest

	const state = useFileUploadState(shared)

	const { multiple } = shared
	const {
		control,
		describedBy,
		disabled,
		readOnly,
		invalid,
		files,
		hasFiles,
		showTooltip,
		handleChange,
		openPicker,
		clearFiles,
		dragOver,
		handleDragEnter,
		handleDragOver,
		handleDragLeave,
		handleDrop,
	} = state

	// The built-in filled state carries its own clear button, which can't nest
	// inside a trigger `<button>`; it renders a plain container plus the overlay
	// trigger in {@link DropSelection}. Empty, or caller `children` (no built-in
	// clear button): a single trigger `<button>` opens the picker.
	const filled = hasFiles && children == null

	// The root of each state. One of the two is mounted at a time. The root of
	// the empty state is also its trigger.
	const emptyRef = useRef<HTMLButtonElement>(null)

	const filledRef = useRef<HTMLDivElement>(null)

	const overlayRef = useRef<HTMLButtonElement>(null)

	const generatedId = useId()

	// The empty zone names itself through its own id, so a consumer id takes that place.
	const emptyId = id ?? generatedId

	// The `filled` value that the last event can make, when focus was in the
	// zone at that event. Otherwise `null`.
	const refocusRef = useRef<boolean | null>(null)

	// Each event that can swap the state first notes if focus is in the zone,
	// and the state that the event can make. The hidden input is outside the
	// zone, but the native picker leaves focus on the control that opened it.
	const noteFocus = (next: boolean) => {
		const zone = filledRef.current ?? emptyRef.current

		refocusRef.current = zone?.contains(document.activeElement) ? next : null
	}

	const handlePickChange = (event: ChangeEvent<HTMLInputElement>) => {
		noteFocus(children == null)

		handleChange(event)
	}

	const handleZoneDrop = useStableEvent((event: DragEvent) => {
		noteFocus(children == null)

		handleDrop(event)
	})

	const handleClear = () => {
		noteFocus(false)

		clearFiles()
	}

	// The trigger of the state that shows takes the focus of the hidden input.
	const focusTrigger = () => focusFromInput(overlayRef.current ?? emptyRef.current)

	const dragProps = {
		'data-drag-over': dataAttr(dragOver),
		onDragOver: composeEventHandlers(onDragOver, handleDragOver),
		onDragEnter: composeEventHandlers(onDragEnter, handleDragEnter),
		onDragLeave: composeEventHandlers(onDragLeave, handleDragLeave),
		onDrop: composeEventHandlers(onDrop, handleZoneDrop),
	}

	// The swap unmounts the focused control. Focus then moves to the control
	// that replaces it, not to the page. A note from an event that kept the
	// state (a re-pick, or a drop with no accepted file) does not match a later
	// swap from `children`, so that swap leaves focus alone.
	useEffect(() => {
		const expected = refocusRef.current

		refocusRef.current = null

		if (expected !== filled) return

		const target = filled ? overlayRef.current : emptyRef.current

		focusFromInput(target)
	}, [filled])

	return (
		<>
			{/* Sibling of the trigger, not nested inside it: a focusable `<input>`
			    inside an interactive control produces nested-interactive markup. */}
			<FileUploadHiddenInput
				{...state.hiddenInput}
				ariaLabel={triggerLabel(children, intl.formatMessage(fileUploadMessages.uploadFile))}
				onChange={handlePickChange}
				forwardFocus={focusTrigger}
			/>
			{filled ? (
				<div
					data-slot="file-upload"
					id={id}
					{...props}
					ref={filledRef}
					data-disabled={dataAttr(disabled)}
					className={cn(k.dropzone, 'relative h-40 w-full', className)}
					{...dragProps}
				>
					<DropSelection
						files={files}
						multiple={multiple}
						disabled={disabled}
						readOnly={readOnly}
						labelledBy={control?.labelledBy}
						describedBy={describedBy}
						invalid={invalid}
						alwaysTooltip={showTooltip}
						overlayRef={overlayRef}
						onPick={openPicker}
						onClear={handleClear}
					/>
				</div>
			) : (
				<button
					data-slot="file-upload"
					{...props}
					ref={emptyRef}
					id={emptyId}
					type="button"
					// The self-reference adds the content of the button to the name. A name
					// from the consumer replaces it.
					aria-labelledby={
						props['aria-labelledby'] ??
						(control?.labelledBy ? `${control.labelledBy} ${emptyId}` : undefined)
					}
					aria-describedby={joinAriaIds([props['aria-describedby'], describedBy])}
					disabled={disabled}
					{...invalidAttrs(invalid)}
					onClick={composeEventHandlers(props.onClick, openPicker)}
					className={cn(k.dropzone, 'h-40 w-full', className)}
					{...dragProps}
					{...(readOnly && lockedProps)}
				>
					{dropPrompt(children)}
				</button>
			)}
			{state.refusal}
		</>
	)
}
