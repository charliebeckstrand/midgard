'use client'

import { CornerLeftDown } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { FocusEvent, MouseEvent, ReactNode } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { joinAriaIds } from '../../hooks/use-aria-ids'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import type { IntlShape } from '../../primitives/intl/types'
import type { Color } from '../../recipes'
import { k } from '../../recipes/kata/tag-input'
import { Flex } from '../../structure/flex'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { keyByOccurrence } from '../../utilities/key-by-occurrence'
import { BadgeRemovableInternal } from '../badge/badge-removable'
import { ControlUnnamed } from '../control/control-unnamed'
import { useControlFallbackLabel } from '../control/use-control-fallback-label'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useControlTypedVerdict } from '../control/use-control-typed-verdict'
import { IconButton } from '../icon-button'
import type { InputProps } from '../input'
import { Input } from '../input'
import type { TokenRejection } from './tag-input-utilities'
import { describeRejection, hasSeparator, splitTokens } from './tag-input-utilities'
import { useTagInput } from './use-tag-input'
import { useTagInputKeyboard } from './use-tag-input-keyboard'
import { useTagInputRowScroll } from './use-tag-input-row-scroll'

const messages = defineMessages({
	addTags: {
		id: 'ui.tagInput.addTags',
		defaultMessage: 'Add tags',
		description: 'The name of a tag field with no label and no placeholder of its own.',
	},
	tags: {
		id: 'ui.tagInput.tags',
		defaultMessage: 'Tags',
		description: 'The name of the list of the tags in a tag field.',
	},
	addTag: {
		id: 'ui.tagInput.addTag',
		defaultMessage: 'Add tag',
		description: 'The name of the button that adds the typed text as a tag.',
	},
	required: {
		id: 'ui.tagInput.required',
		defaultMessage: 'Add at least one tag.',
		description: 'The validation message of a required tag field that holds no tag.',
	},
})

/**
 * The props of the remove button of a chip. A press on the button keeps the
 * focus in the input, and its click does not reach the frame. All chips share
 * this one object, so it does not render a chip.
 */
const REMOVE_PROPS = {
	onMouseDown: (event: MouseEvent<HTMLButtonElement>) => event.preventDefault(),
	onClick: (event: MouseEvent<HTMLButtonElement>) => event.stopPropagation(),
}

/**
 * The text of the error Message of a refused draft. Only an absent
 * `invalidMessage` takes the default, which names the refused tokens in the
 * draft. `null` and `false` suppress the Message.
 */
function resolveInvalidMessage(
	intl: IntlShape,
	invalidMessage: ReactNode,
	draft: string,
): ReactNode {
	return invalidMessage === undefined ? describeRejection(intl, splitTokens(draft)) : invalidMessage
}

/**
 * The description of a locked field: a hidden list of its tags. A locked chip
 * has no remove button, so a keyboard user who tabs to the field hears no tag.
 * The visible list does not describe the input, because its name "Tags" would
 * be the description.
 *
 * @returns The id for the `aria-describedby` of the input and the hidden
 * element. Both are empty while the field is not locked or holds no tag.
 */
function useLockedTagsDescription(locked: boolean, tags: string[]) {
	const intl = useIntl()

	const id = useId()

	if (!locked || tags.length === 0) return { id: undefined, element: null }

	return {
		id,
		element: (
			<span hidden id={id}>
				{intl.formatList(tags, { type: 'conjunction' })}
			</span>
		),
	}
}

/**
 * The look of each tag of a {@link TagInput}.
 */
export type TagInputTagOptions = {
	/** The badge color of each tag. @defaultValue 'zinc' */
	color?: Color
}

/** The badge color of each tag: the `color` of `tag`, else `'zinc'`. */
function resolveTagColor(tag: TagInputTagOptions | undefined): Color {
	return tag?.color ?? 'zinc'
}

/**
 * Props for {@link TagInput}: controlled/uncontrolled tag list plus `max`, `validate`, the `onReject` report, and `<Form>` binding via `name`.
 *
 * @see {@link TagInput}
 */
export type TagInputProps = Omit<
	InputProps,
	| 'value'
	| 'defaultValue'
	| 'onChange'
	| 'onValueChange'
	| 'prefix'
	| 'suffix'
	| 'invalid'
	| 'type'
	| 'children'
> & {
	/** Binds the tag list to an enclosing Form field. `Form.defaultValues` seeds `string[]`. */
	name?: string
	/** The look of each tag. */
	tag?: TagInputTagOptions
	/**
	 * Controlled tag values. Pair it with `onValueChange`; `null` is
	 * controlled-and-empty (CONVENTIONS §7.3).
	 */
	value?: string[] | null
	/** Initial tag values when uncontrolled. */
	defaultValue?: string[]
	/** Fires when the tag list changes. */
	onValueChange?: (value: string[]) => void
	/**
	 * Placeholder shown while the tag list is empty. It also names the input,
	 * where no `aria-label` and no wrapping `<Field>`/`<Label>` does. With no
	 * placeholder either, the name is "Add tags", in the language of the reader.
	 */
	placeholder?: string
	/**
	 * Maximum number of tags. At the cap the field refuses each addition, and the
	 * tags stay removable.
	 */
	max?: number
	/**
	 * Shows the tags and refuses each change. The field adds no tag and removes
	 * none, and the chips show no remove button. The input stays focusable, and
	 * the tags describe it.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Gates a trimmed tag before it is committed. Return `false` to reject.
	 *
	 * @remarks
	 * Runs after the empty/duplicate/`max` checks, so it only sees novel,
	 * within-limit candidates.
	 */
	validate?: (tag: string) => boolean
	/**
	 * Fires when a commit refuses tags: the tags `validate` turned away, the ones
	 * already held, and how many had no room.
	 *
	 * Every commit splits four ways, and `onValueChange` reports one part of it.
	 * The live region announces the other three, and this callback gives them to
	 * the caller, for example to count what a paste dropped. It does not change
	 * the announcement or the message. To give the text of a refusal in your own
	 * words, use `invalidMessage`. `rejected` is also what the field puts back in
	 * the draft; `duplicates` and `overLimit` are not, because the field already
	 * shows both.
	 */
	onReject?: (rejected: TokenRejection) => void
	/**
	 * Error message shown while the draft holds tokens that `validate` refused,
	 * as an error `<Message>` with an id of its own, wired into the
	 * `aria-describedby` of the input, also outside a Field. While it shows, the
	 * live region does not also announce the refusal. Give your own text here to
	 * explain a refusal. Pass `null` (or `false`) to show no message; the live
	 * region then announces the refusal.
	 *
	 * @defaultValue The refused tag and `'is not a valid tag.'`, or the count and `'tags are not valid.'` for more than one, in the language of the reader.
	 */
	invalidMessage?: ReactNode
	/**
	 * Sets the invalid state on or off, over the bound field, the refused draft,
	 * and the Control. When omitted, a field error or a refused draft sets it,
	 * and else it inherits from the enclosing Control.
	 * @defaultValue `false`, or `true` when the bound form field has an error, `validate` refuses the draft, or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Requires at least one tag. The typed draft does not count.
	 *
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	required?: boolean
	/**
	 * Lets the tags wrap onto more rows. The add button then stays at the end of
	 * the first row, and the text input takes the row below the tags. Without
	 * `wrap`, the tags stay on one row and scroll on the inline axis.
	 * @defaultValue false
	 */
	wrap?: boolean
}

/**
 * A field for a list of tags. It shows its tags as removable badges in the
 * `<Input>` prefix. It is controlled or uncontrolled via
 * `value`/`defaultValue`. It commits on Enter, comma, blur, the Add button or a
 * paste. Backspace removes the trailing tag, and `validate` and `max` gate the
 * additions. While the label of a tag truncates, a hover of its chip and a
 * keyboard focus of its remove button show the full label in a tooltip (WCAG
 * 1.4.10).
 *
 * @remarks
 * Binds to an enclosing `<Form>` field by `name` (the inner text input stays
 * nameless). A reset of that Form also drops the typed draft and the refused
 * mark. Resolves `disabled` and `readOnly` against an enclosing
 * `<Control>`. Then the tags stay, and no tag is added or removed. A
 * disabled or read-only field has no remove button, so a list of the tags describes
 * the input, and a keyboard user who tabs to it hears the tags. A consumer
 * `onKeyDown`, `onPaste`, or `onBlur` runs before the handler of the field.
 * At the cap the input is read-only rather than disabled,
 * so the tags stay removable and the control isn't grayed. A blur to the Add
 * button keeps the draft, so the Tab key can reach the button. The draft
 * commits when the focus leaves the button for a different element. A blur of
 * the window, such as a change of the browser tab, keeps the draft too. Announces
 * each add/remove/duplicate/limit outcome to the live region and returns focus
 * to the input after a removal (WCAG 4.1.3, 2.4.3).
 *
 * **A paste commits every token in it.** `onPaste` reads `clipboardData`
 * before the default insertion, because a native `<input>` removes the
 * newlines of a pasted spreadsheet column from its value. Every commit channel
 * uses the same tokenizer, so all of them accept the same text.
 *
 * **`required` asks for a tag, not for a draft.** The draft `<input>` takes
 * `aria-required` and no native `required`. A native `required` on it stops the
 * submit of a field that has tags but an empty draft. A custom validity on the
 * draft stops a native submit only while the list is empty. A `<Form>` sets
 * `noValidate`, and refuses the empty list itself.
 *
 * Tokens `validate` refuses stay in the draft, mark the field invalid, and show
 * the `invalidMessage` below the field until the next keystroke. A mistyped
 * code in a list of forty is thus visible and directly editable, not announced
 * once and lost (WCAG 3.3.1).
 */
export function TagInput({
	name: nameProp,
	size,
	tag,
	value,
	defaultValue,
	onValueChange,
	placeholder,
	disabled,
	readOnly,
	required,
	max,
	validate,
	onReject,
	invalidMessage: invalidMessageProp,
	invalid: invalidProp,
	ref,
	className,
	'aria-label': ariaLabel,
	'aria-describedby': ariaDescribedBy,
	onKeyDown,
	onPaste,
	onBlur,
	wrap = false,
	...props
}: TagInputProps) {
	const name = useControlName(nameProp)

	const inputRef = useRef<HTMLInputElement>(null)

	const addRef = useRef<HTMLButtonElement>(null)

	// The Control cascade: an explicit `disabled` or `required` wins over the
	// enclosing Control. A disabled or read-only field keeps its tags and adds
	// none.
	const ambient = useControlProps({ id: props.id, disabled, readOnly, required })

	// The inner Input is nameless, so the field registers the id that it renders.
	const scope = useControlScope(name, ambient.id, ambient)

	const locked = ambient.disabled === true || ambient.readOnly === true

	const intl = useIntl()

	const fallbackLabel = useControlFallbackLabel(placeholder ?? intl.formatMessage(messages.addTags))

	const [inputValue, setInputValue] = useState('')

	// Set when a commit refused tokens, and cleared on the next keystroke. The
	// field gets `invalid` only from a bound Form field, so this verdict and its
	// Message are the visible sign of a refused draft. While the verdict holds,
	// the draft is the refused tokens joined by a space, so the Message reads
	// them back from the draft.
	const verdict = useControlTypedVerdict({
		describedBy: ariaDescribedBy,
		message: resolveInvalidMessage(intl, invalidMessageProp, inputValue),
	})

	const setRefused = verdict.setInvalid

	// The draft and the refused mark are the partial entry of the field, so a
	// reset drops them with the tags. Otherwise a later blur commits the old
	// draft.
	const dropDraft = () => {
		setInputValue('')

		setRefused(false)
	}

	const { tags, atMax, addTags, removeTag, setTouched, invalid, resetRef } = useTagInput({
		name,
		value,
		defaultValue,
		onValueChange,
		max,
		validate,
		onReject,
		onReset: dropDraft,
		// The error Message is an alert, so the live region does not say the
		// refusal again while the Message shows it.
		announceRejected: invalidMessageProp !== undefined && !invalidMessageProp,
	})

	const setRefs = useComposedRefs(inputRef, resetRef, ref)

	const missing = ambient.required === true && tags.length === 0

	// A required field needs at least one tag. The draft holds no value of the
	// field, so a native `required` on it blocks a submit that has tags. A custom
	// validity on the draft blocks the submit only while the list is empty.
	useEffect(() => {
		inputRef.current?.setCustomValidity(missing ? intl.formatMessage(messages.required) : '')
	}, [missing, intl])

	/**
	 * The commit path of every channel (Enter, comma, blur, the Add button, a
	 * paste): split the text into tokens, add the tokens that pass, and keep the
	 * refused tokens in the draft.
	 */
	const commit = useCallback(
		(raw: string) => {
			if (locked) return

			const tokens = splitTokens(raw)

			if (tokens.length === 0) return

			const rejected = addTags(tokens)

			setInputValue(rejected.join(' '))

			setRefused(rejected.length > 0)
		},
		[addTags, locked, setRefused],
	)

	const keyboard = useTagInputKeyboard({
		inputValue,
		commit,
		removeTag,
		tagCount: tags.length,
	})

	// A consumer handler runs first. Its `preventDefault()` cancels the commit or
	// the removal of the key (CONVENTIONS.md §3.9).
	const handleKeyDown = composeEventHandlers(onKeyDown, (event) => {
		if (locked) return

		keyboard(event)
	})

	// The touched mark and the commit keep the state of the field true, so a
	// consumer `preventDefault()` does not skip them. A blur to the Add button
	// keeps the draft: a commit clears the draft, and the empty draft disables
	// the button as the Tab key moves the focus to it. The handler composes the
	// consumer `onBlur` itself, because the React Compiler skips a component
	// that gives a function that reads a ref to `composeEventHandlers`.
	const handleBlur = useCallback(
		(event: FocusEvent<HTMLInputElement>) => {
			onBlur?.(event)

			setTouched()

			if (event.relatedTarget === addRef.current) return

			if (isWindowBlur(event)) return

			commit(inputValue)
		},
		[commit, inputValue, onBlur, setTouched],
	)

	// The draft that the input kept for the Add button commits when the focus
	// goes from the button to a different element.
	const handleAddBlur = useCallback(
		(event: FocusEvent<HTMLButtonElement>) => {
			if (event.relatedTarget === inputRef.current) return

			if (isWindowBlur(event)) return

			commit(inputValue)
		},
		[commit, inputValue],
	)

	const handleSubmit = useCallback(() => {
		commit(inputValue)

		focusFromInput(inputRef.current)
	}, [commit, inputValue])

	// A consumer handler runs first, and its `preventDefault()` keeps the paste as
	// ordinary typing, as a paste with no delimiter is.
	const handlePaste = composeEventHandlers(onPaste, (event) => {
		// At the cap the field is read-only, so the default paste does nothing.
		if (locked || atMax) return

		const pasted = event.clipboardData.getData('text')

		// A paste with no delimiter is typing. It goes in at the caret, so the user
		// can paste one code into a draft and continue to edit.
		if (!hasSeparator(pasted)) return

		event.preventDefault()

		// The paste goes in at the caret, not at the end, so the commit reads the
		// text that the field would show.
		const input = event.currentTarget

		const start = input.selectionStart ?? inputValue.length

		const end = input.selectionEnd ?? inputValue.length

		commit(inputValue.slice(0, start) + pasted + inputValue.slice(end))
	})

	// One identity for the mount, so a keystroke in the draft does not render
	// each chip.
	const handleRemove = useStableEvent((index: number) => {
		removeTag(index)

		// Returns focus to the input after badge removal (WCAG 2.4.3). The field
		// stays focusable at the cap (read-only, not disabled), so this lands even
		// when the removal is what clears the cap.
		focusFromInput(inputRef.current)
	})

	// Duplicate controlled values ('a','a') collide on a bare value key;
	// repeats get an occurrence suffix (the validate path dedupes, the
	// controlled path can't).
	const keyedTags = keyByOccurrence(tags)

	const tagColor = resolveTagColor(tag)

	const tagsDescription = useLockedTagsDescription(locked, tags)

	// On one row, the list scrolls, and a new tag scrolls into view.
	const listRef = useTagInputRowScroll(tags.length, wrap)

	// The list sits in the prefix `<span>` of the ControlFrame `<span>`, so it is
	// a `<span>` and not a `<ul>`.
	const badges =
		tags.length > 0 ? (
			<Flex
				as="span"
				ref={listRef}
				data-slot="tags"
				data-wrap={dataAttr(wrap)}
				// An inner slot: the chips are two steps below the host, so the field
				// keeps the height of an Input.
				data-density="inner"
				role="list"
				aria-label={intl.formatMessage(messages.tags)}
				// A disabled field dims its tags, and this state tells AT. WCAG 1.4.3
				// exempts the text of an inactive component, and axe reads the state here.
				aria-disabled={ariaAttr(ambient.disabled)}
				gap="xs"
				wrap={wrap}
				className={k({ wrap }).tags}
			>
				{keyedTags.map(({ value: label, key }, index) => (
					// The chip sits in the inner slot of the row, two steps below the
					// control, so it takes that step with no `size`. A locked chip has no
					// remove button and no Tab stop.
					<BadgeRemovableInternal
						key={key}
						role="listitem"
						label={label}
						color={tagColor}
						className={k().badge}
						value={index}
						removeProps={REMOVE_PROPS}
						onRemove={locked ? undefined : handleRemove}
					/>
				))}
			</Flex>
		) : undefined

	// The box of the add button while the tags wrap.
	const addBox = wrap && tags.length > 0

	const addButton = (
		<IconButton
			ref={addRef}
			aria-label={intl.formatMessage(messages.addTag)}
			icon={CornerLeftDown}
			mirror
			disabled={locked || atMax || inputValue.trim() === ''}
			onMouseDown={(event) => event.preventDefault()}
			onClick={handleSubmit}
			onBlur={handleAddBlur}
		/>
	)

	return (
		<>
			<ControlUnnamed>
				<Input
					{...props}
					id={scope.id}
					aria-describedby={joinAriaIds([verdict.describedBy, tagsDescription.id])}
					ref={setRefs}
					size={size}
					disabled={disabled}
					// `false` keeps an ambient `required` off the draft too. The custom
					// validity above enforces it on the tag list.
					required={false}
					aria-required={ariaAttr(ambient.required)}
					// At the cap the input is read-only, not disabled: a disabled child trips
					// the frame's has-[>:disabled] chrome and grays the whole control, so
					// read-only blocks new entries while existing tags stay removable. The
					// prop goes as given, so the Input resolves it against the Control as
					// the field does.
					readOnly={atMax || readOnly}
					// The `invalid` prop wins. Else a field error or a refused draft forces
					// invalid, and otherwise the Input inherits ambient Control/Field
					// state. The inner Input is intentionally nameless.
					invalid={invalidProp ?? (invalid || verdict.invalid || undefined)}
					placeholder={tags.length === 0 ? placeholder : undefined}
					// Yields to a wrapping `<Field>`/`<Label>`: an own name shadows it, and a
					// placeholder is not a programmatic name. Names the field only when
					// nothing else does.
					aria-label={ariaLabel ?? fallbackLabel}
					value={inputValue}
					onChange={(event) => {
						setInputValue(event.target.value)

						setRefused(false)
					}}
					onKeyDown={handleKeyDown}
					onPaste={handlePaste}
					onBlur={handleBlur}
					prefix={badges}
					suffix={
						// With `wrap`, the button sits in a box with the height of one row of
						// tags, so it aligns with the first row. The box is always there, and
						// the strut holds its place in the children, so the first tag does
						// not remount the button and take its focus.
						<span className={cn(addBox && k().add.row)}>
							{addBox && <span aria-hidden data-density="inner" className={k().add.strut} />}
							{addButton}
						</span>
					}
					className={cn(k().input, className, atMax && 'cursor-not-allowed')}
				/>
			</ControlUnnamed>

			{verdict.message}

			{tagsDescription.element}
		</>
	)
}
