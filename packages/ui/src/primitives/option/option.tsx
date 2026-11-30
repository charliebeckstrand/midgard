'use client'

import { Check } from 'lucide-react'
import { type ComponentProps, memo, use, useCallback, useId } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { createContext } from '../../core/create-context'
import { dataAttr } from '../../core/data-attr'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { k } from '../../recipes/kata/option'
import { capitalizeFirst } from '../../utilities/capitalize-first'
import { isActivationKey } from '../../utilities/keyboard-navigation'
import type { KeyedStore } from '../../utilities/keyed-store'
import { Glyph } from '../glyph/glyph'

/**
 * Props for {@link Option}: selection state (`selected`, `disabled`), the
 * `onSelect` handler, and the active-descendant / commit-on-Tab behavior flags.
 */
export type OptionProps = {
	selected: boolean
	/**
	 * Disables the option, so that it cannot be selected.
	 * @defaultValue false
	 */
	disabled?: boolean
	onSelect: () => void
	/**
	 * Stamps a stable `id` the owning combobox/textbox points its
	 * `aria-activedescendant` at, and blocks mousedown from pulling focus off
	 * that input. Off for focus-roving lists (listbox/select), which move real
	 * focus to the option.
	 * @defaultValue false
	 */
	activeDescendant?: boolean
	/**
	 * Single-select focus-roving lists: Tab commits the focused option before
	 * the keystroke leaves the widget (APG select pattern: Tab accepts, Escape
	 * cancels). Skipped when the option is already selected: `onSelect` on
	 * the current value clears a `nullable` selection. The event is not
	 * consumed; the owning panel redirects the focus move.
	 * @defaultValue false
	 */
	commitOnTab?: boolean
} & Omit<
	ComponentProps<'div'>,
	'onSelect' | 'role' | 'aria-selected' | 'aria-disabled' | 'tabIndex'
>

// Selection and the focus hold run after a consumer `preventDefault()`.
const alwaysRun = { checkForDefaultPrevented: false }

/** The slots of an option row. */
const slots = k()

/**
 * Shared option row for select-like components: stamps `role="option"` with
 * `aria-selected`/`aria-disabled`, renders a selected-state check icon, and handles Enter/Space activation.
 *
 * @remarks
 * For active-descendant lists it mints a stable `id` and `preventDefault`s
 * mousedown to keep DOM focus on the owning input; an explicit `id` always
 * wins. With `commitOnTab`, an unselected option commits on Tab before the
 * keystroke leaves the widget. A consumer `onClick`, `onKeyDown`, or
 * `onMouseDown` runs first. Its `preventDefault()` does not cancel selection,
 * which is the activation the row exists to perform. The row and its check
 * icon follow the nearest density scope through stepped classes, and they read
 * no context. The keyed selection store of {@link createSelectOption} renders
 * only the rows whose `selected` state changes, so a commit does not render each
 * option in the list. The row is also memoized: a render of the option with
 * the same props, such as for a new host context, skips the row.
 */
function OptionImpl({
	children,
	className,
	selected,
	disabled,
	onSelect,
	activeDescendant = false,
	commitOnTab = false,
	id,
	onClick,
	onKeyDown,
	onMouseDown,
	...props
}: OptionProps) {
	const autoId = useId()

	// Only mint an id for active-descendant lists; an explicit id always wins.
	const optionId = id ?? (activeDescendant ? autoId : undefined)

	// A bare `<Glyph icon={Check}>` sized from the recipe's icon scale: this primitive
	// never imports `<Icon>` from `components/`.
	const checkIcon = (
		<Glyph icon={Check} aria-hidden="true" data-slot="icon" className={cn(slots.check)} />
	)

	return (
		<div
			id={optionId}
			className={cn(slots.base)}
			{...props}
			// After the spread: a consumer prop must not drop the row out of the
			// list (role), the roving model (tabIndex), or its state.
			role="option"
			aria-selected={selected}
			aria-disabled={ariaAttr(disabled)}
			data-selected={dataAttr(selected)}
			data-disabled={dataAttr(disabled)}
			tabIndex={-1}
			// Composed after the spread: the consumer handler runs first. Selection
			// is the activation the row exists to perform, so a consumer
			// `preventDefault()` does not cancel it (CONVENTIONS §3.9).
			onClick={composeEventHandlers(
				onClick,
				() => {
					if (!disabled) onSelect()
				},
				alwaysRun,
			)}
			onKeyDown={composeEventHandlers(
				onKeyDown,
				(event) => {
					if (isActivationKey(event.key)) {
						event.preventDefault()

						if (!disabled) onSelect()
					}

					if (event.key === 'Tab' && commitOnTab && !disabled && !selected) onSelect()
				},
				alwaysRun,
			)}
			// Active-descendant lists keep DOM focus on the owning input;
			// `preventDefault` stops mousedown from transferring focus. The focus
			// hold keeps the active descendant true, so it takes no gate either.
			onMouseDown={
				activeDescendant
					? composeEventHandlers(onMouseDown, (event) => event.preventDefault(), alwaysRun)
					: onMouseDown
			}
		>
			<span className={cn(slots.content, className)}>{children}</span>
			{checkIcon}
		</div>
	)
}

/**
 * Shared, memoized option row for select-like components. See
 * {@link OptionImpl} for behavior.
 *
 * @internal
 */
export const Option = memo(OptionImpl)

/** Props for {@link OptionLabel}. @internal */
export type OptionLabelProps = ComponentProps<'span'>

/** Primary label for a select-like option. @internal */
export function OptionLabel({ className, ...props }: OptionLabelProps) {
	return <span {...props} className={cn(slots.label, className)} />
}

/** Props for {@link OptionDescription}. @internal */
export type OptionDescriptionProps = ComponentProps<'span'>

/** Secondary description for a select-like option. @internal */
export function OptionDescription({ className, children, ...props }: OptionDescriptionProps) {
	return (
		<span {...props} className={cn(slots.description, className)}>
			<span className="flex-1 truncate">{children}</span>
		</span>
	)
}

/** Props for {@link OptionText}. @internal */
export type OptionTextProps = ComponentProps<'span'>

/**
 * Stacks an {@link OptionLabel} over an {@link OptionDescription}. Without it,
 * the description sits beside the label. It takes the free width of the row.
 *
 * @internal
 */
export function OptionText({ className, ...props }: OptionTextProps) {
	return <span {...props} className={cn(slots.text, className)} />
}

/**
 * Props for a select-like option produced by `createSelectOption`; `value` is
 * matched against the host's selection. The row `<div>` takes the rest, except
 * the keys that the option owns: its role, its selection state, and its tab stop.
 *
 * @internal
 */
export type SelectOptionProps<TValue = unknown> = {
	/** The value that a press on the option selects. */
	value: TValue
	/**
	 * Disables the option, so that it cannot be selected.
	 * @defaultValue false
	 */
	disabled?: boolean
	/** The classes of the content of the option, which holds `children` beside the check icon. */
	className?: string
	/**
	 * Explicit id, overriding the auto-generated one. Set this when the option
	 * renders inside a `VirtualOptions` with `getOptionId`. The host needs a
	 * data-driven, predictable id to point `aria-activedescendant` at before the
	 * row mounts. React's auto-`id` is opaque and minted per instance, so it can't
	 * supply one.
	 */
	id?: string
	/**
	 * Windowed-list a11y position from `VirtualOptions`' render `meta`: spread
	 * directly (`{...meta}`) so a windowed listbox still reports the option's
	 * true "n of m" position.
	 */
	'aria-setsize'?: number
	/** Windowed-list a11y position from `VirtualOptions`' render `meta`; see `aria-setsize`. */
	'aria-posinset'?: number
} & Omit<
	ComponentProps<'div'>,
	'onSelect' | 'role' | 'aria-selected' | 'aria-disabled' | 'tabIndex'
>

/**
 * Selection state a {@link createSelectOption} host exposes through its context.
 * `selection` tells for each option value whether it is selected. It is a keyed
 * store with a fixed identity, so a selection change renders only the options
 * whose state changes, not each option of the list. Make it with
 * {@link useOptionSelection}. The context also holds the `multiple` flag, the
 * `onSelect` callback fired when an option is activated, and the `capitalize`
 * flag that first-word-capitalizes string option labels at render.
 *
 * @internal
 */
export type OptionSelectionContext<TValue = unknown> = {
	selection: KeyedStore<TValue, boolean>
	multiple?: boolean
	onSelect: (value: TValue) => void
	capitalize?: boolean
}

// The host's `capitalize` flag, which each `Option` hands to its own `Label`.
// A `Label` that reads the whole selection context re-renders on each selection
// change. This boolean does not change with the selection, so a `Label` skips
// that work.
const [CapitalizeContext] = createContext('OptionCapitalize', { default: false })

/**
 * Factory for select-like option components. Consumers supply the data-slot
 * prefix and a hook that reads the host's selection
 * {@link OptionSelectionContext}. The generated `Option` and `Label` call it.
 *
 * `Option` owns the selected-state check icon. The icon takes its size
 * from the nearest density scope.
 *
 * @returns The bound `{ Option, Label, Text, Description }` set, each pre-wired with
 * the host's `data-slot` prefix and selection hook.
 * @remarks Pass the hook that `createContext` generates for the host context.
 * It throws outside a provider, so an orphan option fails at render with a
 * message that names the host. A raw `use(Context)` returns the missing-value
 * sentinel, and the fault then shows as an unnamed error at the first click.
 *
 * @internal
 */
export function createSelectOption<
	TValue = unknown,
	TContext extends OptionSelectionContext<TValue> = OptionSelectionContext<TValue>,
>(config: {
	slotPrefix: string
	/**
	 * Pass for active-descendant lists (combobox); each option gets a stable
	 * `id` the owning input references. Omit for focus-roving lists.
	 */
	activeDescendant?: boolean
	/**
	 * Reads the host's selection context. Pass the hook that `createContext`
	 * generates, so that an orphan option throws a named error.
	 */
	useSelection: () => TContext
}) {
	function SelectOption({
		value,
		disabled,
		className,
		children,
		...props
	}: SelectOptionProps<TValue>) {
		const { selection, multiple, onSelect, capitalize } = config.useSelection()

		// The option reads only its own state, so a selection change renders only
		// the options that the change selects or clears.
		const selected = useKeyedValue(selection, value)

		// Stable per option (the host's `onSelect` is stable and `value` is fixed),
		// so the memoized `Option` can bail when `selected` is unchanged.
		const handleSelect = useCallback(() => onSelect(value), [onSelect, value])

		const label = capitalize && typeof children === 'string' ? capitalizeFirst(children) : children

		return (
			<CapitalizeContext value={capitalize ?? false}>
				<Option
					data-slot={`${config.slotPrefix}-option`}
					{...props}
					selected={selected}
					disabled={disabled}
					onSelect={handleSelect}
					className={className}
					activeDescendant={config.activeDescendant}
					// Focus-roving single-select only: active-descendant lists keep DOM
					// focus on the input (the option never sees the keydown), and
					// multi-select toggles stay put until an explicit Enter/Space/click.
					commitOnTab={!config.activeDescendant && !multiple}
				>
					{label}
				</Option>
			</CapitalizeContext>
		)
	}

	function Label({ className, children, ...props }: OptionLabelProps) {
		// The host's `capitalize` formats string labels at render: the same JS
		// mechanism every select-family surface uses (custom nodes pass through
		// as authored). The enclosing `Option` supplies the flag.
		const capitalize = use(CapitalizeContext)

		const label = capitalize && typeof children === 'string' ? capitalizeFirst(children) : children

		return (
			<OptionLabel data-slot={`${config.slotPrefix}-label`} className={className} {...props}>
				{label}
			</OptionLabel>
		)
	}

	function Text({ className, ...props }: OptionTextProps) {
		return <OptionText data-slot={`${config.slotPrefix}-text`} className={className} {...props} />
	}

	function Description({ className, ...props }: OptionDescriptionProps) {
		return (
			<OptionDescription
				data-slot={`${config.slotPrefix}-description`}
				className={className}
				{...props}
			/>
		)
	}

	return {
		/** A selectable option of the enclosing list, which carries the `value` that a press selects. */
		Option: SelectOption,
		/** The primary text of an option; renders a `<span>`. */
		Label,
		/**
		 * A wrapper that stacks the label of an option over its description; renders a
		 * `<span>`. Without it, the description sits beside the label.
		 */
		Text,
		/** The secondary text of an option; renders a `<span>`. */
		Description,
	}
}
