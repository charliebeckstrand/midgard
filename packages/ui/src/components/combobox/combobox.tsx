'use client'

import { useInteractions } from '@floating-ui/react'
import { useComposedRefs } from 'motion/react'
import type { ClipboardEventHandler, ComponentProps, ReactNode, Ref } from 'react'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import type { ScaleStep } from '../../core/density/scale'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { useEmptyResults } from '../../hooks/use-empty-results'
import { useKeyboardSettled } from '../../hooks/use-keyboard-settled'
import { useSelectableValueChange } from '../../hooks/use-selectable-value-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { FloatingPlacement } from '../../primitives/floating/floating-middleware'
import { useFloatingDisclosure } from '../../primitives/floating/use-floating-disclosure'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useGlass } from '../../primitives/glass/context'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import {
	hasOptionSelection,
	useOptionSelection,
} from '../../primitives/option/use-option-selection'
import { DeferredQueryContext, QueryContext } from '../../primitives/query/context'
import { useQueryValue } from '../../primitives/query/use-query-value'
import { SelectTrigger } from '../../primitives/select/select-trigger'
import { VirtualItemSourceContext } from '../../primitives/virtual/context'
import type { scale } from '../../recipes/kata/combobox'
import { k } from '../../recipes/kata/combobox'
import type { SelectionValueProps } from '../../types/selection-value'
import { resolveOption } from '../../utilities/resolve-option'
import { scrollWithin } from '../../utilities/scroll-within'
import { useControl } from '../control/context'
import { useControlAffixText } from '../control/use-control-affix-text'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useControlSurface } from '../control/use-control-surface'
import { SelectionClearButton } from '../input/input-clear-button'
import type { ClearableOptions } from '../input/input-clearable'
import type { TruncateOptions } from '../listbox/listbox-truncate'
import { ComboboxInput } from './combobox-input'
import { ComboboxPanel } from './combobox-panel'
import { ComboboxToggle } from './combobox-toggle'
import { emptyStatusMessage, resolveInputDisplay, resolveInputTitle } from './combobox-utilities'
import { ComboboxContext } from './context'
import { useComboboxHighlight } from './use-combobox-highlight'
import { useComboboxInput } from './use-combobox-input'
import { routeFloatingOpenChange, useComboboxState } from './use-combobox-state'
import { useComboboxTrigger } from './use-combobox-trigger'

/** The defaults of `clearable`: the clear button keeps its own name. */
const CLEAR_DEFAULTS: ClearableOptions = {}

const messages = defineMessages({
	placeholder: {
		id: 'ui.combobox.placeholder',
		defaultMessage: 'Search',
		description: 'The placeholder of a field that filters a list of options as the reader types.',
	},
})

type ComboboxBaseProps<T> = {
	/** Id for the input. Resolves through the explicit prop, then an enclosing `<Control>` or `<Field>`. */
	id?: string
	/** The name of the form field that the combobox binds to, in a `Form`. */
	name?: string
	/**
	 * The text of the input when it is empty.
	 * @defaultValue `'Search'`, in the language of the reader.
	 */
	placeholder?: string
	/**
	 * Formats a stored value for the input's resting display: what shows when the
	 * user is not typing. Under `multiple` a single selection reads as its label,
	 * and anything past one as a `"N selected"` count. The full list shows on hover
	 * as the input's `title`.
	 *
	 * Tighter than `Listbox`, which joins up to three, and for a reason particular
	 * to this control. A listbox trigger is a button whose text truncates and
	 * stops, while this is a text input. A joined value longer than the field
	 * therefore scrolls under the caret while the input has focus, and shows the
	 * middle of a sentence. Without a resolver a `multiple` combobox can only ever show the
	 * count, and a single-selection one shows nothing. Supply one wherever the
	 * selection needs to be legible with the panel closed.
	 */
	displayValue?: (value: T) => string
	/**
	 * Names a `multiple` selection the field can only count: everything past one, and
	 * every selection at all when there is no {@link ComboboxBaseProps.displayValue}.
	 *
	 * The threshold stays the control's. WHEN to stop listing labels is a property
	 * of a text input whose content scrolls (see `displayValue`). WHAT the things
	 * are is the caller's. The default `"2 selected"` says how many of nothing in
	 * particular. That is fine beside its own label, and ambiguous in a row of six
	 * filters. There `summarize={(codes) => \`${codes.length} postal codes\`}` reads.
	 *
	 * **Return an empty string to let the `placeholder` through**, which is the same rule an
	 * empty selection already follows. That is what a field whose values are TYPED IN
	 * rather than picked wants. The input stays blank and ready after every commit,
	 * instead of holding a summary the next keystroke has to displace. The
	 * placeholder carries the count. Note the trade. A placeholder is not a
	 * programmatic name and is announced inconsistently. A field doing that owes the
	 * selection another reading.
	 *
	 * The full list is still the input's `title` on hover, unsummarized.
	 *
	 * @defaultValue `` `${selected.length} selected` ``, in the language of the reader.
	 */
	summarize?: (selected: T[]) => string
	/**
	 * The side and the alignment of the panel. A `<side>-auto` value, such as
	 * `'bottom-auto'`, aligns the panel to the edge of the trigger that is nearer
	 * to the edge of the viewport.
	 * @defaultValue 'bottom-start'
	 */
	placement?: FloatingPlacement
	/**
	 * Content before the field, inside the control frame, such as an icon.
	 * Plain text, such as `'https://'`, also describes the field. An element is
	 * not part of the name or the description of the field. To have a screen
	 * reader speak a status in it, pass its id in `aria-describedby`.
	 */
	prefix?: ReactNode
	/**
	 * Content after the field, inside the control frame, in place of the
	 * toggle and the clear button. Plain text also describes the field.
	 */
	suffix?: ReactNode
	/** The density step. Omit it to take the step of the nearest density scope. A step makes the combobox a density scope. */
	size?: ScaleStep<typeof scale>
	/**
	 * Disables the combobox.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Keeps the input focusable and the value submitted, but blocks typing and
	 * opening. A controlled `open` can show the panel, but an option click does
	 * not commit, as with `disabled`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Marks the field required; surfaces `required`/`aria-required` on the input.
	 * A selection satisfies it, so the native `required` drops while a value is
	 * selected, also when the input shows no text.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	required?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	className?: string
	/**
	 * The `autocomplete` attribute of the input. The prop wins over the
	 * `autoComplete` of an enclosing `<Control>`.
	 * @defaultValue the `autoComplete` of the enclosing `<Control>`, else `'off'`.
	 */
	autoComplete?: ComponentProps<'input'>['autoComplete']
	/**
	 * Accessible name for the input. Required when no `<Field>`/`<Label>` wraps
	 * the combobox, since the placeholder is not a programmatic name. An
	 * `aria-labelledby` wins over it.
	 */
	'aria-label'?: string
	/**
	 * Ids of the elements that name the input, for a name already on the page,
	 * merged after the label of the enclosing Field. It wins over `aria-label`.
	 */
	'aria-labelledby'?: string
	/** Consumer-supplied `aria-describedby`, merged ahead of the field's registered description/error ids. */
	'aria-describedby'?: string
	/**
	 * Clears the selection on a click of the selected option.
	 * @defaultValue `true` while neither `value` nor `defaultValue` holds a value, else `false`.
	 */
	nullable?: boolean
	/**
	 * Closes the menu on select.
	 *
	 * @defaultValue `true`, or `false` with `multiple`.
	 */
	closeOnSelect?: boolean
	/**
	 * Clears the value when the user empties the input while editing.
	 * @defaultValue false
	 */
	clearOnEmpty?: boolean
	/**
	 * Shows a clear button in place of the chevron when a value is selected.
	 * The `label` option names the button, by default `'Clear selection'` in
	 * the language of the reader.
	 * @defaultValue false
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Fires when the clear button empties the selection, with the combobox's own
	 * input. It runs *instead of* the default's return-focus, so the handler owns
	 * where focus lands after a clear.
	 *
	 * With no handler, focus returns to the input, because the clear button
	 * unmounts along with the value it cleared and focus would otherwise be lost.
	 * The input opens the menu on focus, though, so that reopens the list the clear
	 * just emptied. Passing the input makes the alternatives one-liners:
	 *
	 * ```tsx
	 * <Combobox clearable onClear={(input) => input?.blur()} />   // leave the field
	 * <Combobox clearable onClear={(input) => input?.focus()} />  // the default, kept
	 * ```
	 *
	 * Leaving the field costs the focus the default was protecting. A clear from
	 * the keyboard lands on `<body>`, so a keyboard user loses their place in the
	 * page (WCAG 2.4.3). Prefer it where clearing is a pointer affordance. The
	 * cleared value itself still reports through `onValueChange`; this hook is
	 * about what happens next, not about the value.
	 */
	onClear?: (input: HTMLInputElement | null) => void
	/**
	 * Capitalizes the first letter (first word only) of the input's resolved
	 * `displayValue` and of each option's string label; custom label nodes
	 * render as authored. One flag sets both surfaces. Display-only: the
	 * underlying query and value are untouched.
	 *
	 * The input applies it to each resolved display string, so the `summarize`
	 * output of a multiple selection is capitalized too.
	 * @defaultValue true
	 */
	capitalize?: boolean
	/**
	 * The options of the truncation of the input text. The input always
	 * truncates its text, so the prop takes no `boolean`. The `tooltip` option
	 * shows the whole value in a hover tooltip while the input truncates it.
	 * The tooltip does not open while the panel is open or the user types, so
	 * it does not cover the options.
	 * @defaultValue `{ tooltip: false }`
	 */
	truncate?: TruncateOptions
	/**
	 * Controlled open state of the menu. Pair it with `onOpenChange`.
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/**
	 * Initial open state of the menu when uncontrolled.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/** Fires when the menu open state changes. */
	onOpenChange?: (open: boolean) => void
	/**
	 * Controlled query of the input. Pair it with `onQueryChange`, which
	 * requests each change: a keystroke, and the clear of a close, a pick, or a
	 * form reset. While the query holds text, the input shows it in place of the
	 * value. An owner can thus fill in a query, clear it, or keep it across a
	 * close. A close reports to `onOpenChange` before it requests the clear.
	 * @defaultValue Uncontrolled, with an empty query that clears on each close.
	 */
	query?: string
	/**
	 * Fires with each change of the input query. Under a controlled `query`, it
	 * requests the change, and the owner can refuse it.
	 */
	onQueryChange?: (query: string) => void
	/**
	 * Marks the options as loading, such as while a fetch for the query runs.
	 * The listbox sets `aria-busy`. An empty list shows "Loading" in place of
	 * "No results", in the language of the reader, and the announcer says it.
	 * The options that the list holds stay, and the reader can select them.
	 * @defaultValue false
	 */
	loading?: boolean
	/**
	 * Fires when a paste reaches the input, before the browser inserts it.
	 *
	 * For a combobox whose values are TYPED IN rather than selected from a fetched list, a pasted
	 * delimited list is one value per token. Call `preventDefault` and commit them through
	 * `onValueChange`. Reading `clipboardData` here is the only point such a list is still
	 * splittable. A native `<input>` strips newlines from its own value. By `onChange` a pasted
	 * spreadsheet column has arrived as one undelimited run, with every boundary destroyed.
	 *
	 * Preventing the default is how the combobox is told the paste was consumed. The draft it
	 * replaced is then dropped and editing ends, the same way selecting an option does. The field
	 * is therefore not left holding a query the handler has already turned into a selection. A
	 * paste left alone is ordinary typing and lands at the caret.
	 *
	 * It does not run while the combobox is read-only or disabled, because the lock blocks each commit.
	 */
	onPaste?: ClipboardEventHandler<HTMLInputElement>
	/**
	 * The ref of the element that takes the focus: the input. Give it as the
	 * `initialFocus` of a `DialogPanel`, or focus it on mount.
	 */
	ref?: Ref<HTMLInputElement>
	/** Root slot identifier. Wrappers override it to stamp their own name. */
	'data-slot'?: string
	/**
	 * Items to render inside the panel. Read the deferred query with
	 * `useComboboxDeferredQuery()`, and filter heavy lists against it to keep
	 * typing responsive. `useComboboxQuery()` also gives the live query, but its
	 * consumer renders again for each keystroke.
	 */
	children: ReactNode
}

// Brings the selected option into view when the list mounts.
function scrollToSelected(node: HTMLDivElement | null) {
	if (!node) return

	const selected = node.querySelector<HTMLElement>('[role="option"][data-selected]')

	if (selected) scrollWithin(selected, { block: 'nearest' })
}

/**
 * Props for {@link Combobox}, discriminated on `multiple` so `value`,
 * `defaultValue`, and `onValueChange` resolve to single or array shapes.
 *
 * @typeParam T - The option value type.
 */
export type ComboboxProps<T> = ComboboxBaseProps<T> & SelectionValueProps<T>

/**
 * A select with a text field that filters its options as the reader types. The
 * options show in a floating panel. Supports single or `multiple` selection,
 * controlled or uncontrolled `value`, and `clearable`/`nullable` affordances.
 * In a `multiple` selection, a value that is selected again goes back to its
 * place, and a new value goes last.
 * Resolves `autoComplete`, `disabled`, `readOnly`, and `required` against an
 * enclosing `<Control>`, takes the step of the nearest density scope (an
 * explicit `size` opens a scope on the trigger and the panel), and registers
 * with `<Form>` under `name`. Tracks the highlight as a virtual
 * active-descendant (APG editable combobox) with DOM focus held on the input,
 * re-anchoring across filter and async option changes. Filtering is
 * consumer-driven: `children` read the live and deferred query via
 * {@link useComboboxQuery} and render matching {@link ComboboxOption}s,
 * supporting both synchronous lists and async option sources. Render a list
 * of items through {@link ComboboxOptions}: past 100 items, it renders only the
 * options in view, and the arrow keys move through the full set by index. Each
 * option must then be one of its `items`. Put a create row into the items, not
 * after the list. The arrow keys do not reach an option outside the items of a
 * windowed list, and a development warning tells you so.
 *
 * @remarks
 * Supply `aria-label` when no `<Field>`/`<Label>` wraps the combobox; the
 * placeholder is not a programmatic name. Composes `<ComboboxOption>` with
 * optional `<ComboboxLabel>`/`<ComboboxDescription>` inside. A filter change
 * moves the highlight to the top match, so Enter picks it. On a device with no
 * hover, such as a phone, a filter change clears the highlight, and only an
 * arrow key sets it.
 *
 * A native form reset of an uncontrolled combobox, or the reset of the `<Form>`
 * that binds it, drops the typed query, and the input shows the value again.
 *
 * While the open list holds no option, the panel shows "No results", or
 * "Loading" while `loading` is set, and the shared announcer speaks it. The panel mounts with each open, so a live
 * region in it would not speak.
 *
 * The input and the panel stamp `data-open` while the panel is open, and the
 * input stamps `data-disabled` while it is disabled.
 *
 * @typeParam T - The option value type.
 */
export function Combobox<T>({
	id,
	name: nameProp,
	value: valueProp,
	defaultValue,
	displayValue,
	summarize,
	onValueChange,
	multiple = false,
	placeholder,
	placement = 'bottom-start',
	prefix,
	suffix,
	size,
	disabled,
	readOnly,
	required,
	invalid,
	nullable: nullableProp,
	closeOnSelect,
	clearOnEmpty = false,
	clearable = false,
	onClear,
	capitalize = true,
	truncate,
	open: openProp,
	defaultOpen,
	onOpenChange,
	query: queryProp,
	onQueryChange,
	loading,
	onPaste,
	className,
	autoComplete,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedBy,
	ref,
	'data-slot': slot = 'combobox',
	children,
}: ComboboxProps<T>) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	const glass = useGlass()

	const control = useControl()

	const surface = useControlSurface()

	const slots = k({ variant: surface })

	// Derived per render: while no value is held on either channel, clicking the
	// selected option clears it. Resolved here and not as a parameter default,
	// which the React Compiler cannot reorder.
	const nullable = nullableProp ?? (valueProp == null && defaultValue == null)

	const handleValueChange = useSelectableValueChange<T>(
		onValueChange as ((value: T | T[] | null) => void) | undefined,
		multiple,
	)

	const {
		value,
		resetRef,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<T | T[]>(name, {
		value: valueProp,
		defaultValue: defaultValue as T | T[] | undefined,
		onValueChange: handleValueChange,
		// While the query is in edit, the field shows the query and not the value,
		// so the reset ends the edit too.
		onReset: () => {
			setEditing(false)

			setQuery('')
		},
	})

	// Resolved after the binding, so the bound field's own errors reach the
	// control: `useControlProps` ORs them with an ambient `error` severity, and a
	// Combobox that withheld them rang only for a `<Field severity>` its consumer
	// set by hand, where the Input beside it rang for its own validator.
	const {
		id: resolvedId,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		required: resolvedRequired,
		invalid: resolvedInvalid,
		autoComplete: resolvedAutoComplete,
		// The name of the panel. The `<Input>` beneath runs the same merge for the
		// input.
		'aria-labelledby': labelledBy,
	} = useControlProps({
		id,
		autoComplete,
		disabled,
		readOnly,
		required,
		invalid: boundInvalid,
		explicitInvalid: invalid,
		'aria-labelledby': ariaLabelledby,
	})

	// In the accessible name, `aria-labelledby` wins over `aria-label`. The input
	// and the panel use the same rule, so both take one name.
	const resolvedLabel = labelledBy ? undefined : ariaLabel

	// Plain text in an affix describes the input, as on an `Input`. The suffix
	// id comes after the prefix id, so AT reads the affixes in the order that
	// they show. The ids join the raw `aria-describedby`, which the `<Input>`
	// beneath merges with the ids of the field.
	const suffixText = useControlAffixText(suffix, ariaDescribedBy, resolvedDisabled)

	const prefixText = useControlAffixText(prefix, suffixText.describedBy, resolvedDisabled)

	const scope = useControlScope(name, resolvedId, {
		required: resolvedRequired,
		disabled: resolvedDisabled,
	})

	const listboxId = useId()

	const inputRef = useRef<HTMLInputElement>(null)

	const optionsRef = useRef<HTMLDivElement>(null)

	// The options container mounts with the portal of the panel, after the open
	// commits. The effects below key on this state, so that they read the
	// options when the container attaches. The ref serves the key handlers.
	const [optionsNode, setOptionsNode] = useState<HTMLDivElement | null>(null)

	const attachOptions = useComposedRefs(optionsRef, setOptionsNode)

	const keyboardWait = useKeyboardSettled()

	const { schedule: keyboardSettled, cancel: cancelPendingOpen } = keyboardWait

	const {
		query,
		deferredQuery,
		menuQuery,
		menuDeferredQuery,
		setQuery,
		open,
		setOpen,
		editing,
		setEditing,
		close,
		select,
		keep,
		flushPending,
		selectionValue,
	} = useComboboxState<T>({
		multiple,
		nullable,
		value,
		closeOnSelect,
		open: openProp,
		defaultOpen,
		inputRef,
		onOpenChange,
		query: queryProp,
		onQueryChange,
		setValue,
		cancelPendingOpen,
	})

	// The panel mounts with each open, and its "No results" line only changes
	// its display. A screen reader speaks neither the text of a new live region
	// nor a change of display. The shared announcer stays mounted, so it speaks
	// the status each time the open list empties (WCAG 4.1.3). While `loading`
	// is set, the status is "Loading".
	const empty = useEmptyResults(optionsNode)

	const status = intl.formatMessage(emptyStatusMessage(loading))

	useA11yAnnouncements(open && empty ? status : '')

	// A read-only or a disabled combobox does not open and does not commit. The
	// guard blocks each open path (input focus and typing, the suffix toggle,
	// floating-ui) and lets a close through. A read-only input stays focusable,
	// its value still submits, and its native readOnly also stops typing.
	const locked = resolvedReadOnly || resolvedDisabled

	// A disabled ancestor `<fieldset>` disables the input but sets no prop, so
	// `locked` stays false. Thus each guard also reads the native state of the
	// input when an event occurs. The Form uses that fieldset as its lock while
	// it submits. A stable event holds the read, because the open guard goes to
	// `routeFloatingOpenChange` during render, and the compiler skips a component
	// that gives a plain function a closure that reads a ref.
	const isLocked = useStableEvent(() => locked || inputRef.current?.matches(':disabled') === true)

	const setOpenGuarded = useCallback(
		(next: boolean) => {
			if (next && isLocked()) return

			setOpen(next)
		},
		[isLocked, setOpen],
	)

	// Enter on the selected option ends a pick with no change to the value. The
	// lock blocks it as it blocks the selection, so on a locked combobox Enter
	// does nothing on any option.
	const guardedKeep = useCallback(() => {
		if (isLocked()) return

		keep()
	}, [isLocked, keep])

	// The virtual highlight (APG editable combobox): DOM focus stays on the
	// input, and the hook is the one writer of the highlight.
	const {
		virtualSources,
		onKeyDown: rovingKeyDown,
		anchorOnOpen,
	} = useComboboxHighlight({
		open,
		multiple,
		deferredQuery,
		inputRef,
		optionsRef,
		optionsNode,
	})

	const openByArrowKey = useCallback(() => {
		if (resolvedReadOnly) return

		// Release any selection frozen for an in-flight close animation so the
		// reopened panel paints `data-selected` this render; otherwise the
		// snapshot lags the live value by a render and the anchoring effect of
		// `useComboboxHighlight`, which reads the DOM, would miss it.
		flushPending()

		anchorOnOpen()

		setOpen(true)
	}, [resolvedReadOnly, flushPending, anchorOnOpen, setOpen])

	const { refs, floatingStyles, getReference, dismiss } = useFloatingDisclosure({
		placement,
		open,
		// An outside press or an Escape closes through close(), as a blur does.
		onOpenChange: routeFloatingOpenChange(setOpenGuarded, close),
		matchReferenceWidth: true,
		// A panel taller than the space on its side of the trigger shrinks into that
		// space and scrolls, as a menu does.
		fitHeight: true,
	})

	const { getReferenceProps, getFloatingProps } = useInteractions([dismiss])

	const inputDisplay = resolveInputDisplay({
		editing,
		query,
		value,
		displayValue,
		summarize,
		multiple,
		intl,
	})

	// The field shows how many are picked; this says which, on hover.
	const inputTitle = resolveInputTitle({ editing, value, displayValue, multiple })

	const inputHandlers = useComboboxInput<T>({
		multiple,
		clearOnEmpty,
		value,
		floatingRef: refs.floating,
		optionsRef,
		open,
		locked,
		setValue,
		setEditing,
		setQuery,
		setOpen: setOpenGuarded,
		openByArrowKey,
		close,
		keep: guardedKeep,
		onTouched: setTouched,
		keyboardSettled,
		rovingKeyDown,
		onPaste,
	})

	// The open guard lets a close through. Thus the trigger reads the lock
	// itself, so that a press under a controlled `open` does not close a locked
	// panel.
	const { onMouseDown: onSuffixMouseDown, onFrameMouseDown } = useComboboxTrigger({
		open,
		close,
		setOpen: setOpenGuarded,
		inputRef,
		isLocked,
		keyboardSettled: keyboardWait,
	})

	const hasValue = hasOptionSelection(value, multiple)

	const clear = resolveOption(clearable, CLEAR_DEFAULTS)

	const showClear = clear !== null && hasValue && !locked

	const clearSuffix = showClear ? (
		<SelectionClearButton
			label={clear.label}
			onClear={() => {
				setValue(multiple ? ([] as T[]) : undefined)

				// A handler owns the focus follow-up, so the default doesn't run first: the
				// input opens the menu on focus, and focusing only to be blurred back out
				// would flash the list open on the way past.
				if (onClear) {
					onClear(inputRef.current)

					return
				}

				focusFromInput(inputRef.current)
			}}
		/>
	) : null

	// A controlled `open` can show the panel past the open guard, so the guard
	// also blocks the selection: a read-only or disabled combobox never commits.
	// A closed panel stays on the page for its exit, and its options keep the
	// handlers of the last open render. Thus a stable event reads `open`, so the
	// second press of a double click does not clear the pick of the first.
	const guardedSelect = useStableEvent((next: T) => {
		if (!open || isLocked()) return

		select(next)
	})

	// The input display reads the live `value`; the menu reads `selectionValue`,
	// which stays frozen until the panel finishes closing.
	const selection = useOptionSelection(selectionValue, multiple)

	const contextValue = useMemo(
		() => ({
			selection,
			multiple,
			onSelect: guardedSelect as (v: unknown) => void,
			capitalize,
		}),
		[selection, multiple, guardedSelect, capitalize],
	)

	// The menu content reads the frozen-through-close query so its filter (and a
	// deeply scrolled virtual window) holds steady during the exit animation; the
	// input display above still reads the live `value`.
	const queryValue = useQueryValue(menuQuery, menuDeferredQuery)

	return (
		<ComboboxContext value={contextValue}>
			<QueryContext value={queryValue}>
				{/* A filtering consumer reads the deferred query alone, so a keystroke
				    renders it one time and not also on the pass of the live query. */}
				<DeferredQueryContext value={menuDeferredQuery}>
					<SelectTrigger
						open={open}
						setReference={refs.setReference}
						getReferenceProps={getReferenceProps}
						slots={slots}
						size={size}
						className={className}
						data-slot={slot}
						frameProps={{
							// The rounded corners of the input do not take a press, so the
							// press falls through to the frame. The frame then toggles the
							// menu, as the chevron does.
							onMouseDown: onFrameMouseDown,
						}}
						prefix={prefixText.node}
						suffix={suffixText.node || clearSuffix || <ComboboxToggle className={slots.toggle} />}
						suffixProps={{
							// Mouse-only toggle affordance; the input carries combobox
							// semantics. Only the default chevron is decorative enough to
							// hide from assistive tech: custom suffix content (e.g. a live
							// Loading) owns its own semantics. Interactive suffix
							// content (the clear button) stops propagation to opt out.
							'aria-hidden': ariaAttr(!(suffixText.node || showClear)),
							onMouseDown: onSuffixMouseDown,
						}}
					>
						<ComboboxInput
							id={scope.id}
							ref={inputRef}
							resetRef={resetRef}
							consumerRef={ref}
							type="text"
							// The prop wins, then the Control, then 'off'. The default is not a
							// parameter default, because that counts as the prop and hides the
							// value of the Control.
							autoComplete={resolvedAutoComplete ?? 'off'}
							aria-label={resolvedLabel}
							// Passed raw: the `<Input>` beneath merges the Field label, so the
							// merged list here would join the Field label two times.
							aria-labelledby={ariaLabelledby}
							// Passed raw, with the ids of the affix text: the `<Input>` beneath
							// runs the same `useControlProps` merge, so resolving it here would
							// join the field's ids twice.
							aria-describedby={prefixText.describedBy}
							open={open}
							controlsId={listboxId}
							disabled={resolvedDisabled}
							readOnly={resolvedReadOnly}
							required={resolvedRequired}
							selected={hasValue}
							invalid={resolvedInvalid}
							value={inputDisplay}
							placeholder={placeholder ?? intl.formatMessage(messages.placeholder)}
							title={inputTitle}
							editing={editing}
							capitalize={capitalize}
							truncateTooltip={truncate?.tooltip ?? false}
							handlers={inputHandlers}
						/>
					</SelectTrigger>

					<ComboboxPanel
						id={listboxId}
						open={open}
						editing={editing}
						multiple={multiple}
						loading={loading}
						emptyText={status}
						glass={glass}
						size={size}
						ariaLabel={resolvedLabel}
						// Names the listbox from the input's name: aria-labelledby (with the
						// Label of the field) wins, else aria-label, else the Label of the field.
						ariaLabelledby={labelledBy ?? (ariaLabel ? undefined : control?.labelledBy)}
						floatingStyles={floatingStyles}
						getFloatingProps={getFloatingProps}
						optionsRef={attachOptions}
						setFloating={refs.setFloating}
						reference={getReference}
						scrollToSelected={scrollToSelected}
						flushPending={flushPending}
						onClose={close}
					>
						<VirtualItemSourceContext value={virtualSources}>{children}</VirtualItemSourceContext>
					</ComboboxPanel>
				</DeferredQueryContext>
			</QueryContext>
		</ComboboxContext>
	)
}
