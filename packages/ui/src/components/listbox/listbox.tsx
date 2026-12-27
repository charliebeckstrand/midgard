'use client'

import type { OpenChangeReason } from '@floating-ui/react'
import { useInteractions } from '@floating-ui/react'
import { ChevronsUpDown } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { FocusEvent, KeyboardEvent, ReactNode, Ref } from 'react'
import { useCallback, useEffect, useId, useMemo, useRef } from 'react'
import type { ScaleStep } from '../../core/density/scale'
import { isTypeaheadKey } from '../../hooks/a11y/use-typeahead'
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
import { SelectTrigger } from '../../primitives/select/select-trigger'
import type { scale } from '../../recipes/kata/listbox'
import { k } from '../../recipes/kata/listbox'
import type { SelectionValueProps } from '../../types/selection-value'
import { resolveOption } from '../../utilities/resolve-option'
import { useControl } from '../control/context'
import { useControlAffixText } from '../control/use-control-affix-text'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useControlSurface } from '../control/use-control-surface'
import { Icon } from '../icon'
import { SelectionClearButton } from '../input/input-clear-button'
import type { ClearableOptions } from '../input/input-clearable'
import { ListboxContext } from './context'
import { ListboxButton } from './listbox-button'
import { ListboxPanel } from './listbox-panel'
import type { TruncateOptions } from './listbox-truncate'
import { isEdgeKey, resolveLabel } from './listbox-utilities'
import { useListboxState } from './use-listbox-state'

/** The defaults of `clearable`: the clear button keeps its own name. */
const CLEAR_DEFAULTS: ClearableOptions = {}

const TRUNCATE_DEFAULTS = { tooltip: false } satisfies TruncateOptions

const messages = defineMessages({
	placeholder: {
		id: 'ui.listbox.placeholder',
		defaultMessage: 'Select',
		description: 'The placeholder of a picker with no selected value.',
	},
})

type ListboxBaseProps = {
	/** The name of the form field that the listbox binds to, in a `Form`. */
	name?: string
	/**
	 * The text of the trigger when no option is selected.
	 * @defaultValue `'Select'`, in the language of the reader.
	 */
	placeholder?: string
	/**
	 * Side and alignment of the panel. A `<side>-auto` value, such as
	 * `'bottom-auto'`, aligns the panel to the edge of the trigger that is nearer
	 * to the edge of the viewport.
	 * @defaultValue 'bottom-start'
	 */
	placement?: FloatingPlacement
	/**
	 * Content before the value, inside the control frame, such as an icon.
	 * Plain text, such as `'Sort:'`, also describes the trigger. An element is
	 * not part of the name or the description of the trigger. To have a screen
	 * reader speak a status in it, pass its id in `aria-describedby`.
	 */
	prefix?: ReactNode
	/**
	 * Content after the value, inside the control frame, in place of the
	 * chevron and the clear button. Plain text also describes the trigger.
	 */
	suffix?: ReactNode
	/** The density step. Omit it to take the step of the nearest density scope. A step makes the listbox a density scope. */
	size?: ScaleStep<typeof scale>
	/**
	 * Disables the field.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Keeps the trigger focusable and the value submitted, but blocks opening and
	 * selection. A controlled `open` can show the panel, but an option click does
	 * not commit, as with `disabled`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Marks the field required; surfaces `aria-required` on the trigger.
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
	/** Id for the trigger; matches the `id` prop on Combobox. Resolves through the explicit prop, then an enclosing `<Control>`/`<Field>`. */
	id?: string
	/**
	 * Names the trigger directly when no `<Field>`/`<Label>` wraps it. The
	 * combobox trigger's text is its value, not its name; a bare Listbox
	 * (e.g. in a toolbar) needs one of these to be reachable. An
	 * `aria-labelledby` wins over it.
	 */
	'aria-label'?: string
	/** Consumer-supplied `aria-describedby`, merged ahead of the field's registered description/error ids. */
	'aria-describedby'?: string
	/** Ids of the elements that name the listbox, merged after the label of the enclosing Field. It wins over `aria-label`. */
	'aria-labelledby'?: string
	/**
	 * Clears the selection on a click of the selected option.
	 * @defaultValue `true` while neither `value` nor `defaultValue` holds a value, else `false`.
	 */
	nullable?: boolean
	/**
	 * Truncates the selected-value label when it overflows the trigger.
	 * Set `false` to let the trigger grow to fit its content. That suits a
	 * `<Group>` or another content-sized parent that collapses the label.
	 * The `tooltip` option shows the whole label in a hover tooltip while the
	 * trigger truncates it. The tooltip does not open while the panel is open.
	 * A label that is not a string shows no tooltip.
	 * @defaultValue true
	 */
	truncate?: boolean | TruncateOptions
	/**
	 * Shows a clear button in place of the chevron when a value is selected. A
	 * custom `suffix` takes the slot before the clear button, as in Combobox.
	 * The `label` option names the button, by default `'Clear selection'` in
	 * the language of the reader.
	 * @defaultValue false
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Capitalizes the first letter (first word only) of each selected
	 * `displayValue` and of each option's string label; custom label nodes
	 * render as authored. Display-only: the underlying value is untouched.
	 * @defaultValue true
	 */
	capitalize?: boolean
	/**
	 * Controlled open state of the menu. Pair it with `onOpenChange`.
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/**
	 * Initial open state of the menu when uncontrolled. A menu that opens as
	 * the listbox mounts takes the focus, as a menu that the trigger opens does.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
	/** Fires when the menu open state changes. */
	onOpenChange?: (open: boolean) => void
	/**
	 * Fires when the focus leaves the widget from the trigger, with the blur
	 * event of the trigger.
	 *
	 * The prop bag is closed, with no rest spread, so a caller cannot give the
	 * trigger an `onBlur` of its own. A blur into the portaled panel is not a
	 * departure and does not fire. That is the part a native `onBlur` on the
	 * trigger gets wrong: the panel is portaled, so a focus move into it reads as
	 * a departure from the trigger.
	 *
	 * The prop fires only for a blur of the trigger. A close by an outside press
	 * or a focus-out from the panel does not move the focus back to the trigger,
	 * so the trigger does not blur. That close marks a bound field touched, but
	 * `onBlur` does not fire.
	 */
	onBlur?: (event: FocusEvent<HTMLButtonElement>) => void
	/**
	 * Fires on a key press on the trigger, before the trigger acts on the key.
	 * Call `preventDefault` to keep the key from opening the panel. An open
	 * panel holds the focus, so a key press in the panel does not fire it.
	 */
	onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void
	/**
	 * The ref of the element that takes the focus: the trigger button. Give it as
	 * the `initialFocus` of a `DialogPanel`, or focus it on mount.
	 */
	ref?: Ref<HTMLButtonElement>
	/** Root slot identifier. Wrappers override it to stamp their own name. */
	'data-slot'?: string
	children: ReactNode
}

/**
 * Props for {@link Listbox}: the shared base (`name`, sizing, `clearable`,
 * `nullable`, open-state control, …) and an optional `displayValue` formatter.
 * They are discriminated on `multiple` into single- or array-valued value/handler shapes.
 *
 * @typeParam T - The option value type.
 */
export type ListboxProps<T> = ListboxBaseProps & {
	/**
	 * Gives the trigger label of a selected value. A string takes `capitalize` and
	 * the truncation tooltip of `truncate`. A node, such as a swatch next to a name, renders as
	 * written and shows no truncation tooltip.
	 */
	displayValue?: (value: T) => ReactNode
} & SelectionValueProps<T>

/**
 * A dropdown whose options can hold a value of any type, as `<ListboxOption>`
 * children. It takes single or `multiple` selection, controlled or
 * uncontrolled, with an optional clear control and a portaled panel. In a
 * `multiple` selection, a value that is selected again goes back to its place,
 * and a new value goes last. Binds to
 * an enclosing Form field by `name`; an explicit `value` wins over the bound
 * field. The trigger and the panel take the step of the nearest density scope,
 * and an explicit `size` opens a scope on each. Enter, Space, ArrowDown, or
 * ArrowUp on the closed trigger opens the panel. A printable key opens it and
 * moves to the first option that matches. Home and End open it and move to the
 * first or the last option. In the open panel, PageUp and PageDown move one
 * page of options. The trigger and the panel stamp
 * `data-open` while the panel is open, and the trigger stamps `data-disabled`
 * while it is disabled. The listbox puts no value in a native form, so a
 * native form reset does not change it. The reset of a `<Form>` sets a bound
 * listbox back to the default of its field. Render a list of items through
 * {@link ListboxOptions}: past 100 items, it renders only the options in view,
 * and the arrow keys and type-ahead move through the full set by index.
 */
export function Listbox<T>({
	name: nameProp,
	value: valueProp,
	defaultValue,
	displayValue,
	onValueChange,
	multiple = false,
	nullable: nullableProp,
	placeholder,
	placement = 'bottom-start',
	prefix,
	suffix,
	size,
	disabled,
	readOnly,
	required,
	invalid,
	className,
	id,
	truncate = true,
	clearable = false,
	capitalize = true,
	open: openProp,
	defaultOpen,
	onOpenChange,
	onBlur,
	onKeyDown,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedBy,
	ref,
	'data-slot': slot = 'listbox',
	children,
}: ListboxProps<T>) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	const glass = useGlass()
	const control = useControl()
	const surface = useControlSurface()

	// Derived per render: while no value is held on either channel, clicking the
	// selected option clears it. Resolved here and not as a parameter default,
	// which the React Compiler cannot reorder.
	const nullable = nullableProp ?? (valueProp == null && defaultValue == null)

	// The shared control cascade: explicit props win, then the enclosing
	// `<Control>`. It also merges the consumer `aria-describedby` with the field's
	// registered ids and resolves `invalid` off the ambient severity, matching
	// Input/Textarea/Slider.
	const handleValueChange = useSelectableValueChange<T>(
		onValueChange as ((value: T | T[] | null) => void) | undefined,
		multiple,
	)

	const {
		value,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<T | T[]>(name, {
		value: valueProp,
		defaultValue: defaultValue as T | T[] | undefined,
		onValueChange: handleValueChange,
	})

	// Resolved after the binding, so the bound field's own errors reach the
	// control: `useControlProps` ORs them with an ambient `error` severity, and a
	// Listbox that withheld them rang only for a `<Field severity>` its consumer
	// set by hand, where the Input beside it rang for its own validator.
	const {
		id: resolvedId,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		required: resolvedRequired,
		// The trigger is a button, so the Field label names it through its `for`,
		// and joins only a consumer `aria-labelledby`.
		'aria-labelledby': labelledBy,
		'aria-describedby': describedBy,
		validation,
	} = useControlProps({
		id,
		disabled,
		readOnly,
		required,
		invalid: boundInvalid,
		explicitInvalid: invalid,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedBy,
	})

	// In the accessible name, `aria-labelledby` wins over `aria-label`. The trigger
	// and the panel use the same rule, so both take one name.
	const resolvedLabel = labelledBy ? undefined : ariaLabel

	// Plain text in an affix describes the trigger, as on an `Input`. The suffix
	// id comes after the prefix id, so AT reads the affixes in the order that
	// they show.
	const suffixText = useControlAffixText(suffix, describedBy, resolvedDisabled)

	const prefixText = useControlAffixText(prefix, suffixText.describedBy, resolvedDisabled)

	const scope = useControlScope(name, resolvedId, {
		required: resolvedRequired,
		disabled: resolvedDisabled,
	})

	const listboxId = useId()

	const triggerRef = useRef<HTMLButtonElement>(null)

	const setTriggerRefs = useComposedRefs(triggerRef, ref)

	const { open, setOpen, select, flushPending, selectionValue } = useListboxState<T>({
		multiple,
		nullable,
		value,
		open: openProp,
		defaultOpen,
		onOpenChange,
		setValue,
	})

	// A read-only or disabled listbox does not open and does not commit.
	const locked = resolvedReadOnly || resolvedDisabled

	// A disabled ancestor `<fieldset>` disables the trigger button but sets no
	// prop, so `locked` stays false. Thus the open guard and the selection also
	// read the native state of the button when an event occurs, as Combobox reads
	// its input. A stable event holds the read, because the open guard goes to
	// floating-ui during render.
	const isLocked = useStableEvent(() => locked || triggerRef.current?.matches(':disabled') === true)

	// readOnly keeps the trigger focusable and the value submitted but blocks
	// every open path (frame click, floating-ui keyboard/typeahead). disabled
	// blocks the same paths. The frame takes the click, not the disabled button.
	// Closing stays allowed, so an externally-opened menu can still dismiss.
	//
	// A close by an outside press or a focus-out from the panel does not move the
	// focus back to the trigger, so the trigger does not blur and
	// `handleTriggerBlur` does not run. Such a close is the blur of the field, so
	// it marks the field touched here, as the date and color pickers do. A Tab
	// out also closes with `'focus-out'` and then blurs the trigger. The second
	// mark has no effect. The frame click gives no reason and marks nothing.
	const setOpenGuarded = useCallback(
		(next: boolean, _event?: Event, reason?: OpenChangeReason) => {
			if (next && isLocked()) return

			setOpen(next)

			if (!next && (reason === 'outside-press' || reason === 'focus-out')) setTouched()
		},
		[isLocked, setOpen, setTouched],
	)

	const { refs, floatingStyles, context, isPositioned, getReference, dismiss } =
		useFloatingDisclosure({
			placement,
			open,
			onOpenChange: setOpenGuarded,
			matchReferenceWidth: true,
			// A panel taller than the space on its side of the trigger shrinks into that
			// space and scrolls, as a menu does.
			fitHeight: true,
			returnFocusTo: triggerRef,
		})

	const { getReferenceProps, getFloatingProps } = useInteractions([dismiss])

	// Tab in either direction exits the composite widget in one keystroke (APG
	// select pattern). By the time the event bubbles here the focused option
	// has already committed itself (single-select). Closing through
	// `context.onOpenChange` with `'focus-out'` keeps `returnFocusTo` from
	// snapping focus back, and re-seating focus on the trigger before the
	// default action runs makes sequential focus navigation proceed from the
	// trigger: forward to the next tabbable, Shift+Tab to the previous. Left
	// to the focus manager, Shift+Tab lands on the trigger itself, costing a
	// second keystroke.
	// The handler, not the context that holds it: the engine rebuilds `context`
	// on every reposition, while `onOpenChange` keeps one identity for the mount
	// (floating-ui keeps it as an effect event).
	const { onOpenChange: onFloatingOpenChange } = context

	const handleTabOut = useCallback(
		(event: KeyboardEvent<HTMLElement>) => {
			if (event.key !== 'Tab') return

			onFloatingOpenChange(false, event.nativeEvent, 'focus-out')

			focusFromInput(triggerRef.current)
		},
		[onFloatingOpenChange],
	)

	// Marks the bound field touched and fires `onBlur` when the focus leaves the
	// widget from the trigger. A blur into the portaled panel (the menu opens)
	// does not count. Mirrors the onBlur of the combobox input. A close by an
	// outside press or a focus-out from the panel does not blur the trigger, so
	// `setOpenGuarded` marks the field touched for it, and `onBlur` does not
	// fire.
	//
	// The panel is found by its id as well as through the floating ref, because
	// the ref is not reliably attached at the moment this fires: a press opens the
	// menu on `click`, and the focus manager moves focus into the panel (raising
	// this blur) in the same beat the panel mounts. Where the ref was still null
	// the guard fell through and the field went touched on the way IN, so a picker
	// showed "required" the first time it was opened and before it was answered.
	const handleTriggerBlur = (event: FocusEvent<HTMLButtonElement>) => {
		// A blur to nowhere (a press on unfocusable ground) still leaves the
		// widget, so `null` falls through to the touch rather than short-circuiting.
		const next = event.relatedTarget as Node | null

		if (refs.floating.current?.contains(next)) return

		if (next !== null && document.getElementById(listboxId)?.contains(next)) return

		setTouched()

		// Past both guards the focus has genuinely left the widget, which is the
		// fact the caller could not reach.
		onBlur?.(event)
	}

	// A key that opened the menu and that the panel takes after the open: a
	// printable key for its type-ahead, or Home or End for its roving.
	const pendingKeyRef = useRef<string | null>(null)

	// ArrowDown and ArrowUp open the closed menu (APG select-only combobox), as
	// on Combobox. Enter and Space open it through the click of the button. A
	// printable key opens it too, and the panel then moves to the first option
	// that matches. Home and End open it, and the panel then moves to the first
	// or the last option. The guard keeps a read-only listbox closed. An open
	// menu holds the focus, so the key reaches the trigger only while the menu
	// is closed. A key that the consumer's `onKeyDown` takes does not open the
	// menu. A printable key, Home, or End with Ctrl, Cmd, or Alt is for the
	// browser, and does not open it either.
	const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		onKeyDown?.(event)

		if (open || locked || event.defaultPrevented) return

		const passed = isTypeaheadKey(event) || isEdgeKey(event)

		if (!passed && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

		event.preventDefault()

		if (passed) pendingKeyRef.current = event.key

		setOpenGuarded(true)
	}

	// The floating element is state, so the effect below runs again when the
	// portal mounts the panel, which can come one commit after the open.
	const floatingElement = context.elements.floating

	// The mount of the panel moves the focus into it. The key then goes to the
	// focused element of the panel. Thus its type-ahead takes a printable key into
	// the same buffer as the keys that follow, and its roving takes Home or End.
	// The key waits for the position of the panel. It moves the focus to an
	// option, and the browser scrolls the page to show that option. In a panel
	// with no position yet, that scroll takes the trigger out of view. The panel
	// then hides and loses the focus. A close drops a key that the panel did not
	// take.
	useEffect(() => {
		const key = pendingKeyRef.current

		if (key === null) return

		if (!open) {
			pendingKeyRef.current = null

			return
		}

		const target = document.activeElement

		if (!isPositioned || !floatingElement || !target || !floatingElement.contains(target)) return

		pendingKeyRef.current = null

		target.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key, bubbles: true }))
	}, [open, floatingElement, isPositioned])

	// The trigger button renders the label verbatim (`undefined` skips the placeholder).
	const label = resolveLabel({
		value,
		displayValue,
		multiple,
		capitalize,
		intl,
	})

	const hasValue = hasOptionSelection(value, multiple)

	const clear = resolveOption(clearable, CLEAR_DEFAULTS)

	const truncation = resolveOption(truncate, TRUNCATE_DEFAULTS)

	const showClear = clear !== null && hasValue && !locked

	const clearSuffix = showClear ? (
		<SelectionClearButton
			label={clear.label}
			onClear={() => {
				setValue(multiple ? ([] as T[]) : undefined)

				focusFromInput(triggerRef.current)
			}}
		/>
	) : null

	// A controlled `open` can show the panel past the open guard, so the guard
	// also blocks the selection: a read-only or disabled listbox never commits.
	const guardedSelect = useCallback(
		(next: T) => {
			if (isLocked()) return

			select(next)
		},
		[isLocked, select],
	)

	// The trigger label reads the live `value` (updates instantly on select); the
	// menu reads `selectionValue`, which stays frozen until the panel finishes
	// closing, keeping the selected row stable during the exit animation.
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

	return (
		<ListboxContext value={contextValue}>
			{/* `display: contents` wrapper: while open, `FloatingFocusManager` inserts a
			    hidden return-focus span as the reference's next sibling
			    (`domReference.insertAdjacentElement('afterend', …)`). Scoping the trigger
			    and panel under it keeps the control a single DOM child of its parent. A
			    `space-y`/`gap` container therefore doesn't shift when the panel opens.
			    `contents` leaves the trigger the flex/grid item it was. Mirrors `DatePicker`. */}
			<div className="contents">
				<SelectTrigger
					open={open}
					setReference={refs.setReference}
					getReferenceProps={getReferenceProps}
					slots={k({ variant: surface })}
					size={size}
					className={className}
					data-slot={slot}
					frameProps={{
						onClick: () => setOpenGuarded(!open),
						// While open, focus lives on the active option in the portaled panel. A
						// mousedown would pull it onto the button; if released off-target, no click
						// fires, stranding focus on the trigger and killing keyboard navigation.
						onMouseDown: open ? (event) => event.preventDefault() : undefined,
					}}
					prefix={prefixText.node}
					suffix={suffixText.node || clearSuffix || <Icon icon={ChevronsUpDown} />}
					suffixProps={
						suffix || showClear || resolvedDisabled
							? undefined
							: {
									// The default chevron is a sibling of the trigger, not part of
									// it; a bare mousedown blurs the focused trigger (focus only
									// returns on the click that follows). preventDefault keeps focus
									// on the trigger; the frame's onClick still toggles the menu.
									onMouseDown: (event) => event.preventDefault(),
								}
					}
				>
					<ListboxButton
						id={scope.id}
						ref={setTriggerRefs}
						open={open}
						controlsId={listboxId}
						ariaLabel={resolvedLabel}
						ariaLabelledby={labelledBy}
						describedBy={prefixText.describedBy}
						disabled={resolvedDisabled}
						readOnly={resolvedReadOnly}
						required={resolvedRequired}
						validation={validation}
						label={label}
						onBlur={handleTriggerBlur}
						onKeyDown={handleTriggerKeyDown}
						placeholder={placeholder ?? intl.formatMessage(messages.placeholder)}
						truncate={truncation !== null}
						truncateTooltip={truncation?.tooltip ?? false}
						truncateTooltipSuppressed={open}
					/>
				</SelectTrigger>

				<ListboxPanel
					id={listboxId}
					open={open}
					glass={glass}
					multiple={multiple}
					size={size}
					ariaLabel={resolvedLabel}
					// Names the listbox from the trigger's name: aria-labelledby (with the
					// Label of the field) wins, else aria-label, else the Label of the field.
					ariaLabelledby={labelledBy ?? (ariaLabel ? undefined : control?.labelledBy)}
					floatingStyles={floatingStyles}
					context={context}
					getFloatingProps={getFloatingProps}
					setFloating={refs.setFloating}
					reference={getReference}
					flushPending={flushPending}
					onTabOut={handleTabOut}
				>
					{children}
				</ListboxPanel>
			</div>
		</ListboxContext>
	)
}
