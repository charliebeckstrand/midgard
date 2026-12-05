import type { UserEvent } from '@testing-library/user-event'
import type { ChangeEvent, FocusEvent, ReactElement } from 'react'
import type { InnerStep } from '../../../core/density'

/**
 * A subject of the pass-through sweep: a render that takes the props the sweep
 * spreads, and the `data-slot` those props must reach.
 */
export type PassthroughSubject = {
	/** Renders the subject with `props` spread onto the element that must receive them. */
	render: (props: { id: string }) => ReactElement
	/** The `data-slot` the props must reach. */
	slot: string
}

/** A skeleton the component publishes for a loading tree. */
export type SkeletonSubject = {
	/** The skeleton render. */
	element: ReactElement
	/** The `data-slot` the real component publishes, which the skeleton must not render. */
	absentSlot: string
	/**
	 * How many placeholders the silhouette draws, where the count is part of the
	 * contract. Omit it where the skeleton only claims to draw something.
	 */
	placeholders?: number
}

/** A subject that becomes an anchor when it is given an `href`. */
export type LinkSubject = {
	/** Renders the subject with `href` on the element that must become the anchor. */
	render: (href: string) => ReactElement
	/** The `data-slot` that must render an `<a>`. */
	slot: string
}

/**
 * A subject that takes the step of its nearest density scope. An explicit
 * `size` makes the subject a scope of its own.
 */
export type DensitySubject = {
	/**
	 * Renders the subject, with `size` as its explicit prop when the sweep
	 * passes one. The sweep passes an inner step, so a control fits too.
	 */
	render: (size?: InnerStep) => ReactElement
	/** The `data-slot` whose step the sweep reads. */
	slot: string
}

/** The props the text-input sweep passes, one leg at a time. */
type TextInputProbe = {
	/** A callback ref, so one probe fits an `<input>` and a `<textarea>` alike. */
	ref?: (element: HTMLElement | null) => void
	placeholder?: string
	disabled?: boolean
	autoComplete?: string
}

/**
 * A text field whose ref, placeholder, disabled state, and `autoComplete`
 * token reach its editable element. Enter keeps the focus in that element.
 */
export type TextInputSubject = {
	/** Renders the subject with `props` on the component under test. */
	render: (props: TextInputProbe) => ReactElement
	/** The `data-slot` of the editable element. */
	slot: string
	/**
	 * The `autocomplete` token that the field sets itself, such as `cc-number`.
	 * This token wins over the token of an enclosing Control. Omit it when the
	 * field takes the token of its Control.
	 */
	autoComplete?: string
	/**
	 * Set `false` for a field whose component takes no `ref`, because it renders
	 * more than one element (CONVENTIONS.md §4.3). The sweep then skips the ref
	 * leg, and `render` does not get `ref`.
	 */
	ref?: false
}

/**
 * A form-bound control whose blur marks its field touched, even when the
 * caller's `onBlur` calls `preventDefault()` (CONVENTIONS.md §3.9).
 */
export type TouchOnBlurSubject = {
	/** Renders the subject bound to the field `name`, with the caller's `onBlur`. */
	render: (props: {
		name: string
		onBlur: (event: FocusEvent<HTMLElement>) => void
	}) => ReactElement
	/** The value the field starts from in `Form.defaultValues`. */
	defaultValue: unknown
	/** The `data-slot` of the element that takes focus. */
	slot: string
}

/**
 * A form-bound control whose change writes its field, even when the caller's
 * `onChange` calls `preventDefault()` (CONVENTIONS.md §3.9).
 */
export type WriteOnChangeSubject = {
	/** Renders the subject bound to the field `name`, with the caller's `onChange`. */
	render: (props: {
		name: string
		onChange: (event: ChangeEvent<HTMLElement>) => void
	}) => ReactElement
	/** The value the field starts from in `Form.defaultValues`. */
	defaultValue: unknown
	/** The `data-slot` of the element that takes the change. */
	slot: string
	/** How the sweep changes it: `text` types a value, `toggle` clicks it on. */
	kind: 'text' | 'toggle'
}

/**
 * A form-bound control in a `Field` with a form-bound `Message`. A refused
 * submit marks the control invalid, describes it with the message, and moves
 * the focus to its Tab stop. A link of a `FormErrorSummary` moves the focus to
 * the same element (WCAG 3.3.1, 2.4.3).
 */
export type FormFieldSubject = {
	/**
	 * Renders the label and the control of the Field, with the control bound to
	 * the field `name`. A group with no `name` prop binds through
	 * `useFormField`.
	 */
	render: (props: { name: string }) => ReactElement
	/**
	 * The value the field starts from in `Form.defaultValues`. A group of radios
	 * starts from a checked value that is not its first, so that its Tab stop is
	 * not its first radio.
	 */
	defaultValue: unknown
	/**
	 * The control takes no `name`, so it takes its invalid state from the
	 * `severity` of its Field. The sweep then sets that severity from the errors
	 * of the field, as a consumer does.
	 */
	invalidFromField?: boolean
}

/**
 * A disclosure whose parts stamp a boolean `data-open` while it is open, and
 * `data-disabled` while it is disabled (CONVENTIONS.md §3.11).
 */
export type DisclosureSubject = {
	/**
	 * The barreled component whose open state the subject drives.
	 * `disclosure-state-boundary.test.ts` reads this name.
	 */
	component: string
	/**
	 * Renders the subject open or closed, and disabled when the sweep passes
	 * `disabled`. An uncontrolled render, such as `defaultOpen`, is enough.
	 */
	render: (props: { open: boolean; disabled?: boolean }) => ReactElement
	/** The `data-slot` of each part that stamps `data-open`, such as the trigger and the content. */
	parts: readonly string[]
	/** The `data-slot` of each part that stamps `data-disabled`. Omit it where nothing can be disabled. */
	disabledParts?: readonly string[]
	/**
	 * The trigger whose `aria-controls` names the panel. The sweep asserts that
	 * the trigger names the panel while the panel is mounted, and names nothing
	 * while it is not, so the reference never dangles. Omit it where no part
	 * names another with `aria-controls`.
	 */
	controls?: {
		/** The `data-slot` of the trigger. */
		trigger: string
		/** Finds the panel in the document body, or `null` where it is not mounted. */
		panel: (root: HTMLElement) => Element | null
	}
}

/** A named, canonical render a gate drives. */
type Scenario = {
	/** Scenario name, printed by every gate that sweeps this entry. */
	name: string
	/** The canonical render. */
	element: ReactElement
}

/**
 * A scenario in one of the three axe-gated corpora, so it may carry capability
 * columns. The gates that keep their own list (focus, traps, roved) extend
 * {@link Scenario} instead, because `corpus` does not reach them and a column
 * written there would be swept by nothing.
 */
export type Case = Scenario & {
	/**
	 * Subjects for the pass-through sweep. A family entry carries one per
	 * component it publishes, so `description list` covers its list, its term,
	 * and its details. Omit it where the entry's subject is not a component that
	 * takes DOM props.
	 */
	passthrough?: readonly PassthroughSubject[]
	/**
	 * Skeletons the component publishes. A list, because one entry can publish
	 * more than one silhouette: `progress` has a bar and a gauge.
	 */
	skeleton?: readonly SkeletonSubject[]
	/**
	 * Subjects that swap their element for an anchor when given an `href`. A
	 * list, because one entry can publish more than one such subject.
	 */
	link?: readonly LinkSubject[]
	/**
	 * Subjects that take the step of the nearest density scope. A list,
	 * because one entry can publish more than one: `slider in field` covers the
	 * slider and the range slider.
	 */
	density?: readonly DensitySubject[]
	/**
	 * Text fields whose ref, placeholder, disabled state, and `autoComplete`
	 * token reach the editable element, and whose editable element keeps the
	 * focus on Enter.
	 */
	textInput?: readonly TextInputSubject[]
	/** Form-bound controls whose blur marks the field touched, whatever the caller's `onBlur` does. */
	touchOnBlur?: readonly TouchOnBlurSubject[]
	/** Form-bound controls whose change writes the field, whatever the caller's `onChange` does. */
	writeOnChange?: readonly WriteOnChangeSubject[]
	/**
	 * Form-bound controls whose refused submit marks them invalid, describes
	 * them with the error, and focuses their Tab stop.
	 */
	formField?: readonly FormFieldSubject[]
	/** Disclosures whose parts stamp their open state and their disabled state. */
	disclosure?: readonly DisclosureSubject[]
}

/**
 * A case whose overlay has no controlled-open prop: `open` drives it open
 * through a real interaction before the gate asserts against the document.
 */
export type InteractiveCase = Case & {
	/** Drives the real interaction that opens the surface. */
	open: (user: UserEvent) => Promise<void>
}

/**
 * A dismissable surface that moves keyboard focus into itself when it opens.
 * `open` drives the real interaction and returns the trigger focus left. Scoped
 * to surfaces that focus programmatically (an explicit `.focus()`); the modal
 * Overlay family's layout-dependent trap is real-browser-only (see
 * `focus.test.tsx`).
 */
export type FocusCase = Scenario & {
	/** Drives the real interaction that opens the surface, and returns the element the trigger focus left. */
	open: (user: UserEvent) => Promise<HTMLElement>
}

/**
 * A modal surface whose trap must contain Tab while open and return focus to
 * its trigger on Escape. `trigger` is the accessible name of the opening
 * button; `surface` resolves the open trapped surface. Asserted only by the
 * real-browser floating-ui project (`browser/floating-ui/trap-corpus.test.tsx`):
 * the trap walks floating-ui's layout-dependent `tabbable` pass, which jsdom
 * resolves to zero-size, so the focus guards never engage there.
 */
export type TrapCase = Scenario & {
	/** Accessible name of the opening button. */
	trigger: string
	/** Resolves the open trapped surface. */
	surface: () => Promise<HTMLElement>
}

/**
 * A roved item whose description ink lands on the item wash.
 *
 * `element` renders the surface already open. The gate stamps `data-active` on
 * the item rather than driving a hover, because that attribute is what the
 * roving cursor sets: deterministic where a pointer is not, and a listbox roves
 * its first option on open anyway.
 *
 * `descriptionSlot` names the `data-slot` the recipe inks, stated beside the
 * fixture that renders it so a rename moves both together.
 */
export type RovedCase = Scenario & {
	/** The `data-slot` the recipe inks, stated beside the fixture that renders it. */
	descriptionSlot: string
	/**
	 * How the list roves: `focus` moves the real focus to the row, and its focus
	 * wash grounds it. `cursor` marks the row `data-active`, and the cursor mark
	 * of the list grounds it.
	 */
	roves: 'focus' | 'cursor'
}
