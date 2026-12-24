'use client'

import type { ReactNode } from 'react'
import {
	useCallback,
	useEffect,
	useId,
	useInsertionEffect,
	useRef,
	useSyncExternalStore,
} from 'react'
import { createContext } from '../../core/create-context'
import { noopSubscribe } from '../../utilities/noop'
import { sameElements, sameShallow } from '../../utilities/same-elements'
import { ControlSubmitLock, useControlLock } from '../control/context'
import type { FormFieldTargets } from './form-field-targets'
import { hasFormIssues } from './form-issues'
import { parseFormPath, readField } from './form-path'

/** Snapshot of a form's reactive state: field values, per-field errors/touched/dirty/validating maps, the derived `dirty`/`valid`/`touched`/`validating`/`submitting` flags, and the issue of the whole form. */
export type FormStateValue = {
	values: Record<string, unknown>
	errors: Record<string, string[] | undefined>
	touchedFields: Record<string, boolean>
	/** The fields whose value differs from its default. A field in a row compares to the start value of its row. A clean field has no entry. */
	dirtyFields: Record<string, boolean>
	/** The fields that wait for an answer from the server. */
	validatingFields: Record<string, boolean>
	dirty: boolean
	/** Whether no field has an issue. The issue of the whole form does not count. */
	valid: boolean
	/** Whether the reader touched a field. */
	touched: boolean
	/** Whether a field waits for an answer from the server. */
	validating: boolean
	submitting: boolean
	/**
	 * The issue of the whole form, which is about no one field, or `null`. A
	 * `{ formError }` return of `onSubmit`, an `onSubmit` that throws, `setFormError`, and the rule of the
	 * whole form of `schemaResolver` set it. The next submit and a reset clear it.
	 */
	formError: string | null
	/**
	 * The key of each row of each list in `values`, by the name of the list.
	 * `useFormList` gives them. A key stays with its row when the row moves.
	 */
	rowKeys: Record<string, readonly string[]>
}

/**
 * One change of the rows of a list. An index is a position in the list at the
 * time of the change. An insert with no `index` adds the row at the end.
 *
 * @internal
 */
export type FormRowChange =
	| { type: 'insert'; index?: number; row: object }
	| { type: 'remove'; index: number }
	| { type: 'move'; from: number; to: number }

/** Imperative form mutators. Stable across renders, so reading them never forces a re-render. */
export type FormActions = {
	getValue: (name: string) => unknown
	/**
	 * Writes the value of a field. A name such as `stops.1.day` writes the field
	 * `day` of the row at the index `1` of the list `stops`, and a write to an
	 * absent row does nothing. A write of the whole list makes new rows, so the
	 * issues of the old rows go. To change the rows, use `useFormList`.
	 */
	setValue: (name: string, value: unknown) => void
	/**
	 * Adds, removes, or moves a row of a list. `useFormList` calls it.
	 *
	 * @internal
	 */
	changeRows: (list: string, change: FormRowChange) => void
	setErrors: (errors: Record<string, string | string[] | undefined>) => void
	/** Sets the issue of the whole form, or clears it with `null` or `''`. */
	setFormError: (formError: string | null) => void
	/**
	 * Marks one field, or each field of a list, as touched. Under
	 * `validateOn: 'touched'`, it validates each field that it marks, so a step
	 * that the reader skips shows its issues when a Next button marks its fields.
	 * A field that is already touched keeps its issues. The name of a list also
	 * marks each field of its rows. A call while a press is down takes effect at
	 * the end of the press, so that a new message does not move the pressed
	 * control. A reset before that drops the call.
	 */
	setTouched: (names: string | readonly string[]) => void
	reset: (nextDefaults?: Record<string, unknown>) => void
}

/**
 * Text that a control holds and that leaves its field with no value, such as
 * half a date.
 *
 * @internal
 */
export type FormUnreadText = {
	/** The name of the field. */
	name: string
	/** The text. A new text is a new edit, also when the reader discarded the last one. */
	text: string
	/** The value that the field had before the text. */
	last: unknown
}

/**
 * External-store interface over the reducer's `formState`. Lets fields
 * subscribe to a single slice instead of the whole state. Built in
 * {@link useFormStore}; provided through `FormStoreContext`.
 *
 * @internal
 */
export type FormStore = {
	subscribe: (listener: () => void) => () => void
	/** Subscribes to the changes of one field slice only, so a change of another field does not call `listener`. */
	subscribeField: (name: string, listener: () => void) => () => void
	getState: () => FormStateValue
	getServerState: () => FormStateValue
	/**
	 * Whether the form holds edits that a leave loses: a field differs from its
	 * baseline, and no {@link FormStore.settle} call named the current values. Text
	 * that a control cannot read is such an edit too.
	 */
	isUnsaved: () => boolean
	/**
	 * Marks `values` as values that a submit saved. Text that a control cannot
	 * read is not in them, so it stays unsaved. Each write of a field gives a new values object,
	 * so the next edit is unsaved again. The call takes effect at once, because
	 * the form can unmount in the commit that follows it.
	 */
	settle: (values: FormStateValue['values']) => void
	/** Marks the current values and texts as edits that the reader gave up. Like {@link FormStore.settle}, it takes effect at once. */
	discard: () => void
	/**
	 * Sets the text of a control that the value of its field does not hold, by an
	 * id of the control, or ends it with `undefined`.
	 */
	setUnread: (control: string, text: FormUnreadText | undefined) => void
	/** The texts of {@link FormStore.setUnread} whose field is still empty. A new array on each change. */
	getUnread: () => readonly FormUnreadText[]
	/**
	 * Marks a field whose value must not go to storage, such as a password. The
	 * mark stays after the control unmounts, because the form keeps the value.
	 */
	markPrivate: (name: string) => void
	/** Whether {@link FormStore.markPrivate} marked the field, or a field in a row of the list `name`. */
	isPrivate: (name: string) => boolean
}

const [FormStoreContext, useFormStoreContext] = createContext<FormStore | undefined>('FormStore', {
	default: undefined,
})

/**
 * Returns the store of the enclosing form, or `undefined` outside a `Form`. A
 * part reads it to act on the state outside a render, such as in a listener.
 *
 * @internal
 */
export function useFormStoreHandle(): FormStore | undefined {
	return useFormStoreContext()
}

/**
 * Subscribes to whether the enclosing form holds edits that a leave loses
 * ({@link FormStore.isUnsaved}).
 *
 * @returns `false` outside a `Form` and on the server.
 * @internal
 */
export function useFormUnsaved(): boolean {
	const store = useFormStoreContext()

	return useSyncExternalStore(
		store?.subscribe ?? noopSubscribe,
		() => store?.isUnsaved() ?? false,
		() => false,
	)
}

/**
 * Marks a field of the enclosing form as private while `name` is set, so
 * `FormDraft` never stores its value ({@link FormStore.markPrivate}).
 *
 * @internal
 */
export function useFormPrivateField(name: string | undefined): void {
	const store = useFormStoreContext()

	useEffect(() => {
		if (name) store?.markPrivate(name)
	}, [store, name])
}

/**
 * Tells the enclosing form that a control holds `text`, which leaves its field
 * with no value ({@link FormStore.setUnread}).
 *
 * @param name - The name of the field, or `undefined` while its value holds the text.
 * @param text - The text.
 * @param last - The value that the field had before the text, with a stable identity.
 * @remarks An `<Activity>` that hides the control keeps the text, and an
 * insertion effect also stays live in a hidden tree. It must not set state, so
 * each change waits for a microtask. The next text of a control replaces the
 * last one, so the form is never clean between the two.
 * @internal
 */
export function useFormUnreadText(name: string | undefined, text: string, last: unknown): void {
	const store = useFormStoreContext()

	const id = useId()

	const current = useRef<FormUnreadText | undefined>(undefined)

	useInsertionEffect(() => {
		if (!store || !name) return

		current.current = { name, text, last }

		queueMicrotask(() => store.setUnread(id, current.current))

		return () => {
			current.current = undefined

			queueMicrotask(() => store.setUnread(id, current.current))
		}
	}, [store, id, name, text, last])
}

const formActions = createContext<FormActions | undefined>('FormActions', { default: undefined })

const FormActionsContext = formActions[0]

/**
 * Returns the enclosing form's {@link FormActions} (imperative mutators), or
 * undefined outside a `Form`. The actions object is referentially stable, so
 * subscribing to it never triggers a re-render: the preferred way to mutate a
 * form without reading its state.
 *
 * @see {@link useFormField} for per-field value/error subscription.
 * @see {@link useFormStatus} for the form-level flags.
 */
export const useFormActions = formActions[1]

const [FormResetContext, useFormResetContext] = createContext<number>('FormReset', { default: 0 })

/**
 * Returns how many times the enclosing form has reset: by a reset button, or by
 * `reset` from the actions or the submit helpers.
 *
 * @returns The reset count, or `0` outside a `Form`.
 * @remarks A reset that leaves a field's value as it was does not change the
 * field slice. A control that keeps its own state about the typed text (a
 * partial entry, a typed verdict) reads this count to drop that state.
 * @internal
 */
export function useFormResets(): number {
	return useFormResetContext()
}

const [FormFailureContext, useFormFailureContext] = createContext<number>('FormFailure', {
	default: 0,
})

/**
 * Returns how many submit attempts of the enclosing form have failed. A
 * refused submit fails. So does a handler that throws, or that returns or sets a
 * field issue or an issue of the whole form.
 *
 * @returns The failure count, or `0` outside a `Form`.
 * @remarks The count goes up for each failure, and a reset does not set it back.
 * A part that answers a failure, such as `FormError`, compares the count with
 * the count that it saw last.
 * @internal
 */
export function useFormFailures(): number {
	return useFormFailureContext()
}

const [FormErrorWritesContext, useFormErrorWritesContext] = createContext<number>(
	'FormErrorWrites',
	{ default: 0 },
)

/**
 * Returns how many times the enclosing form has written an issue that
 * `FormError` shows. Such an issue is about the whole form, or about a field with
 * no control and no `Message`. A refused submit, a returned issue, and a call of
 * `setFormError` or `setErrors` each write one. An issue of a field that is
 * returned or set counts only after a failed submit, with no reset after it.
 *
 * @returns The write count, or `0` outside a `Form`.
 * @remarks `FormError` keys its alert by the count, so each write shows a new
 * alert, which a screen reader speaks once.
 * @internal
 */
export function useFormErrorWrites(): number {
	return useFormErrorWritesContext()
}

const [FormFieldTargetsContext, useFormFieldTargetsContext] = createContext<
	FormFieldTargets | undefined
>('FormFieldTargets', { default: undefined })

/**
 * Returns the registry of the control ids of the enclosing form, or undefined
 * outside a `Form`. A part that moves the focus reads it after a commit. To
 * render from the ids, use {@link useFormFieldTargets}.
 *
 * @internal
 */
export function useFormFieldRegistry(): FormFieldTargets | undefined {
	return useFormFieldTargetsContext()
}

/**
 * Wires the form store and actions into context for descendant field hooks.
 * It also gives the registry of the control ids of the fields, when the owner
 * of the form gives one.
 *
 * @internal
 */
export function FormProvider({
	store,
	actions,
	resets,
	failures = 0,
	formErrorWrites = 0,
	submitting = false,
	targets,
	children,
}: {
	store: FormStore
	actions: FormActions
	resets: number
	/** How many submit attempts have failed. A provider with no submit leaves it at `0`. */
	failures?: number
	/** How many times the form has written an issue that `FormError` shows. A provider with no submit leaves it at `0`. */
	formErrorWrites?: number
	/**
	 * Whether a submit of this form runs. It sets the submit lock of
	 * {@link useControlLock} for the parts of this form only, so the submit
	 * lock of an enclosing form does not reach them. A provider with no submit
	 * leaves it at `false`.
	 */
	submitting?: boolean
	/** The registry of the control ids of the fields, which a `FormError` and a refused submit read. A provider with neither leaves it out. */
	targets?: FormFieldTargets
	children: ReactNode
}) {
	return (
		<FormActionsContext value={actions}>
			<FormStoreContext value={store}>
				<FormResetContext value={resets}>
					<FormFailureContext value={failures}>
						<FormErrorWritesContext value={formErrorWrites}>
							<ControlSubmitLock submitting={submitting}>
								<FormFieldTargetsContext value={targets}>{children}</FormFieldTargetsContext>
							</ControlSubmitLock>
						</FormErrorWritesContext>
					</FormFailureContext>
				</FormResetContext>
			</FormStoreContext>
		</FormActionsContext>
	)
}

type FieldSlice = {
	value: unknown
	errors: string[] | undefined
	touched: boolean
	dirty: boolean
	validating: boolean
}

/** Whether two field slices hold the same content. The issues compare by their items. */
function sameFieldSlice(prev: FieldSlice | null, next: FieldSlice | null): boolean {
	if (prev === null || next === null) return prev === next

	return (
		prev.value === next.value &&
		prev.touched === next.touched &&
		prev.dirty === next.dirty &&
		prev.validating === next.validating &&
		sameElements(prev.errors, next.errors)
	)
}

/** One field's slice of form state plus its bound `setValue`/`setTouched` mutators. */
export type FormFieldState = {
	value: unknown
	/** Writes the value of the field. Returns `false` when the lock refuses the write. */
	setValue: (value: unknown) => boolean
	setTouched: () => void
	errors: string[] | undefined
	touched: boolean
	dirty: boolean
	/**
	 * Whether the field waits for an answer from the server.
	 * Meanwhile the field shows no issue, because the answer to the old value is not about the new one.
	 */
	validating: boolean
}

/**
 * Subscribes to a single named field's slice (value, errors, touched, dirty, validating)
 * and returns it alongside bound mutators.
 *
 * @param name - Field key to track, or a field of a row, such as `stops.1.day`
 * (see `useFormList`). Pass undefined to opt out (returns undefined).
 * @returns The field's {@link FormFieldState}, or undefined when `name` is
 * absent or there is no enclosing `Form`.
 * @remarks Re-renders only when this field's slice changes by content. The
 * snapshot is cached and returned by reference when unchanged, so typing in one
 * field does not re-render its siblings. Used by the binding hooks
 * (`useInputValue`, {@link useFormToggle}, {@link useFormValue}).
 *
 * While the field is locked ({@link useControlLock}), `setValue` writes
 * nothing and returns `false`. A submit of the form or a lock scope around the
 * field, such as a read-only `Fieldset`, locks it. A write through
 * {@link useFormActions} still lands.
 */
export function useFormField(name: string | undefined): FormFieldState | undefined {
	const actions = useFormActions()
	const locked = useControlLock()

	// An unchanged field keeps the reference of its last slice.
	const slice = useFormSelection(
		(state): FieldSlice | null =>
			name
				? {
						value: readField(state.values, name),
						errors: state.errors[name],
						touched: state.touchedFields[name] ?? false,
						dirty: state.dirtyFields[name] ?? false,
						validating: state.validatingFields[name] ?? false,
					}
				: null,
		sameFieldSlice,
		name,
	)

	// A locked field refuses the write, so no control changes a locked field.
	const setValue = useCallback(
		(value: unknown) => {
			if (!name || !actions || locked) return false

			actions.setValue(name, value)

			return true
		},
		[actions, name, locked],
	)

	const setTouched = useCallback(() => {
		if (name) actions?.setTouched(name)
	}, [actions, name])

	if (!name || !slice || !actions) return undefined

	return {
		value: slice.value,
		errors: slice.errors,
		touched: slice.touched,
		dirty: slice.dirty,
		validating: slice.validating,
		setValue,
		setTouched,
	}
}

/** The flags of a form or of a group of its fields. */
export type FormStatus = {
	/** Whether a submit of the form runs. It is about the whole form, also for a group. */
	submitting: boolean
	/** Whether a field diverges from its baseline. */
	dirty: boolean
	/** Whether no field has an issue. The issue of the whole form does not count. */
	valid: boolean
	/** Whether the reader touched a field. */
	touched: boolean
	/** Whether a field waits for an answer from the server. */
	validating: boolean
}

/**
 * Subscribes to the flags of the enclosing form, or of a group of its fields,
 * without pulling in field-level state.
 *
 * @param names - The fields of a group, such as the fields of a step or of a
 * tab. With names, `dirty`, `valid`, `touched`, and `validating` read only
 * these fields. The name of a list covers each field of its rows. Without
 * names, they read each field of the form.
 * @returns The current {@link FormStatus}, or undefined outside a `Form`.
 * @remarks Re-renders only when a flag flips. The snapshot is cached and
 * returned by reference while the flags hold, so per-keystroke value changes do
 * not re-render status consumers (submit buttons, dirty guards, the marks of a
 * step). A new `names` array on each render does not render again. SSR-safe.
 * @see {@link useFormField} for per-field subscription.
 * @see {@link useFormSelector} for a value that comes from more than one field.
 * @see {@link useFormActions} for the imperative mutators.
 */
export function useFormStatus(names?: readonly string[]): FormStatus | undefined {
	return useFormSelector((state) => (names ? groupStatus(state, names) : formStatus(state)))
}

function formStatus(state: FormStateValue): FormStatus {
	return {
		submitting: state.submitting,
		dirty: state.dirty,
		valid: state.valid,
		touched: state.touched,
		validating: state.validating,
	}
}

function groupStatus(state: FormStateValue, names: readonly string[]): FormStatus {
	// The name of a list covers the fields of its rows.
	const some = <V,>(map: Record<string, V>, holds: (entry: V) => boolean) =>
		Object.keys(map).some((name) => {
			if (!holds(map[name] as V)) return false

			const list = parseFormPath(state.values, name)?.list

			return names.includes(name) || (list !== undefined && names.includes(list))
		})

	return {
		submitting: state.submitting,
		// The flag of a list compares the whole list, so it stands for its rows.
		dirty: names.some((name) => state.dirtyFields[name] === true),
		valid: !some(state.errors, hasFormIssues),
		touched: some(state.touchedFields, Boolean),
		validating: some(state.validatingFields, Boolean),
	}
}

/**
 * Subscribes to a value that `select` derives from the state of the enclosing
 * form, such as a value that comes from more than one field, or the key of a
 * query that reads a field.
 *
 * @param select - Gives the selection from the whole {@link FormStateValue}:
 * the values, the issues, the touched and dirty maps, and the flags. It must
 * not write to the form.
 * @param equal - Tells if a new selection is the same as the last one, so the
 * caller keeps the last one and does not render again. The default compares
 * one level deep, by `Object.is`: a list by its items, a plain object by its
 * fields, and each other value by itself. A selection that holds a new nested
 * object on each call renders on each change of the form, unless `equal`
 * compares deeper.
 * @returns The selection, or undefined outside a `Form`.
 * @remarks Re-renders only when the selection changes by `equal`. A selector
 * that gives a new object or list on each call thus does not render the caller
 * on each keystroke. The selection that `equal` matches keeps its reference.
 * `select` and `equal` can change on each render: the hook reads the newest of
 * each, and calls `select` again only for a new state or a new `select`.
 * SSR-safe.
 * @see {@link useFormStatus} for the flags of the form or of a group of fields.
 * @see {@link useFormField} for one field.
 */
export function useFormSelector<S>(
	select: (state: FormStateValue) => S,
	equal: (prev: S, next: S) => boolean = sameShallow,
): S | undefined {
	return useFormSelection(select, equal)
}

/**
 * The body of {@link useFormSelector}. With `field`, it subscribes to the
 * changes of that field slice only, so a change of another field does not
 * read `select` again.
 */
function useFormSelection<S>(
	select: (state: FormStateValue) => S,
	equal: (prev: S, next: S) => boolean,
	field?: string,
): S | undefined {
	const store = useFormStoreContext()

	// The last input and its selection. The same state and the same `select`
	// give the cached selection with no new call, so each read of one snapshot
	// gives the same reference, whatever `equal` tells.
	const cacheRef = useRef<{
		state: FormStateValue
		select: (state: FormStateValue) => S
		selection: S
	} | null>(null)

	const read = (state: FormStateValue | undefined): S | undefined => {
		if (!state) return undefined

		const prev = cacheRef.current

		if (prev && prev.state === state && prev.select === select) return prev.selection

		const next = select(state)

		const selection = prev && equal(prev.selection, next) ? prev.selection : next

		cacheRef.current = { state, select, selection }

		return selection
	}

	const subscribe = useCallback(
		(listener: () => void) => {
			if (!store) return noopSubscribe()

			return field === undefined ? store.subscribe(listener) : store.subscribeField(field, listener)
		},
		[store, field],
	)

	return useSyncExternalStore(
		subscribe,
		() => read(store?.getState()),
		() => read(store?.getServerState()),
	)
}

// The error map of no form. One object, so the snapshot keeps its identity.
const NO_ERRORS: FormStateValue['errors'] = {}

/**
 * Subscribes to the error map of the enclosing form.
 *
 * @returns The error map, or an empty map outside a `Form`.
 * @remarks A keystroke that runs no validator keeps the map, so the caller does
 * not render again. A validation run gives a new map.
 * @internal
 */
export function useFormErrors(): FormStateValue['errors'] {
	const store = useFormStoreContext()

	return useSyncExternalStore(
		store?.subscribe ?? noopSubscribe,
		() => store?.getState().errors ?? NO_ERRORS,
		() => store?.getServerState().errors ?? NO_ERRORS,
	)
}

/**
 * Subscribes to the issue of the whole form of the enclosing form.
 *
 * @returns The issue, or `null` without one or outside a `Form`.
 * @internal
 */
export function useFormError(): string | null {
	const store = useFormStoreContext()

	return useSyncExternalStore(
		store?.subscribe ?? noopSubscribe,
		() => store?.getState().formError ?? null,
		() => store?.getServerState().formError ?? null,
	)
}

// The registry of no form. One object, so the snapshot keeps its identity.
const NO_TARGETS: Readonly<Record<string, string>> = {}

/**
 * Subscribes to the control ids that the fields of the enclosing form registered.
 *
 * @returns The control id of each registered field, by field name.
 * @internal
 */
export function useFormFieldTargets(): Readonly<Record<string, string>> {
	const targets = useFormFieldTargetsContext()

	return useSyncExternalStore(
		targets?.subscribe ?? noopSubscribe,
		() => targets?.getSnapshot() ?? NO_TARGETS,
		() => NO_TARGETS,
	)
}

// The messages of no form. One object, so the snapshot keeps its identity.
const NO_MESSAGES: Readonly<Record<string, true>> = {}

/**
 * Subscribes to the fields of the enclosing form that have a mounted error
 * `Message`.
 *
 * @returns `true` for each such field, by field name.
 * @internal
 */
export function useFormMessages(): Readonly<Record<string, true>> {
	const targets = useFormFieldTargetsContext()

	return useSyncExternalStore(
		targets?.subscribe ?? noopSubscribe,
		() => targets?.getMessages() ?? NO_MESSAGES,
		() => NO_MESSAGES,
	)
}

/**
 * The issue that the control of a field shows itself, because it cannot read
 * its text. A form-bound `Message` does not repeat it.
 *
 * @internal
 */
export function useFormFieldShownIssue(name: string | undefined): string | undefined {
	const targets = useFormFieldTargetsContext()

	return useSyncExternalStore(
		targets?.subscribe ?? noopSubscribe,
		() => {
			const refusal = name === undefined ? undefined : targets?.getRefusals()[name]

			return refusal?.shown ? refusal.issue : undefined
		},
		() => undefined,
	)
}
