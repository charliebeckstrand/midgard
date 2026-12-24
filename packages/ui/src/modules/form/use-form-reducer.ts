'use client'

import type { SyntheticEvent } from 'react'
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react'
import { announce } from '../../core/announcer'
import { useStableEvent } from '../../hooks/use-stable-event'
import type {
	FormActions,
	FormRowChange,
	FormStateValue,
	FormStore,
} from '../../primitives/form/context'
import type { FormEmptyTest } from '../../primitives/form/form-empty'
import type { FormFieldRefusal, FormFieldTargets } from '../../primitives/form/form-field-targets'
import { hasFormIssues } from '../../primitives/form/form-issues'
import { readField } from '../../primitives/form/form-path'
import { afterPress } from '../../utilities/after-press'
import { noopSubscribe } from '../../utilities/noop'
import { formReducer } from './engine/form-reducer'
import { seedRows } from './engine/form-rows'
import { invalidFields, mergeRefusals } from './engine/form-submission'
import { normalizeErrors } from './engine/form-validate'
import type { Errors, FieldCheck, FormAction, FormState, RequiredFields } from './engine/types'
import type { FormProps } from './form'
import { useFormChecks } from './use-form-checks'
import { useFormStore } from './use-form-store'
import { useFormSubmission } from './use-form-submission'
import { useFormSync } from './use-form-sync'

/** Options for {@link useFormReducer}: the state props of `Form`, with `validateOn` resolved. @internal */
type FormReducerOptions<T extends Record<string, unknown>, O> = Pick<
	FormProps<T, O>,
	| 'defaultValues'
	| 'values'
	| 'validate'
	| 'checks'
	| 'onSubmit'
	| 'onSettled'
	| 'onInvalidSubmit'
	| 'onReset'
> &
	Required<Pick<FormProps<T, O>, 'validateOn'>> & {
		/** The issue of the whole form after an `onSubmit` that throws. */
		failureMessage?: string
		/** The issue of a required field that is empty. */
		requiredMessage?: string
		/** The control ids of the fields, which a refused submit reads to move the focus. */
		targets?: FormFieldTargets
	}

/** State, store, actions, and form-element handlers returned by {@link useFormReducer}. @internal */
type FormReducerResult = {
	formState: FormStateValue
	store: FormStore
	actions: FormActions
	handleSubmit: (event: SyntheticEvent<HTMLFormElement>) => Promise<void>
	handleReset: (event: SyntheticEvent<HTMLFormElement>) => void
	/** How many times the form has reset. */
	resets: number
	/** How many submit attempts have failed. */
	failures: number
	/** How many times the form has written an issue that `FormError` shows. */
	formErrorWrites: number
}

// The refusals of a form with no registry. One object, so the snapshot keeps its identity.
const NO_REFUSALS: Readonly<Record<string, FormFieldRefusal>> = {}

// The required fields of a form with no registry.
const NO_REQUIRED: Readonly<Record<string, FormEmptyTest>> = {}

/** The `validatingFields` map of the form state: each field whose check is open. @internal */
function validatingFieldsFor(checks: Record<string, FieldCheck>): Record<string, boolean> {
	const fields: Record<string, boolean> = {}

	for (const name in checks) if (checks[name]?.result === undefined) fields[name] = true

	return fields
}

/**
 * Ends the refusal of a hidden control when the form drops the text of its
 * field: at a new value from another part of the form, or at a reset. A reset
 * that leaves the value as it was drops only a text that is not the value. A
 * hidden control runs no layout effect, so it cannot tell the form itself.
 *
 * @internal
 */
function useHeldRefusals(
	targets: FormFieldTargets | undefined,
	values: Record<string, unknown>,
	resets: number,
): void {
	const last = useRef({ values, resets })

	useLayoutEffect(() => {
		const previous = last.current

		last.current = { values, resets }

		targets?.endHeldRefusals(
			(_, { name, dropped }) =>
				(dropped && resets !== previous.resets) ||
				!Object.is(readField(values, name), readField(previous.values, name)),
		)
	}, [targets, values, resets])
}

/**
 * Calls `onChange` with the names of the fields that became required, or that
 * are no longer required. A message of a field that is no longer required then
 * goes.
 *
 * @internal
 */
function useRequiredChanges(
	targets: FormFieldTargets | undefined,
	onChange: (names: string[]) => void,
): void {
	const report = useStableEvent(onChange)

	const required = useSyncExternalStore(
		targets?.subscribe ?? noopSubscribe,
		() => targets?.getRequired() ?? NO_REQUIRED,
		() => NO_REQUIRED,
	)

	const last = useRef(required)

	useLayoutEffect(() => {
		const previous = last.current

		last.current = required

		const names = Object.keys({ ...previous, ...required }).filter(
			(name) => previous[name] !== required[name],
		)

		if (names.length > 0) report(names)
	}, [required, report])
}

/**
 * Drives the state of `Form` through the form reducer of the engine. It
 * derives `dirty`, `valid`, `touched`, and `validating`, gives the value, touched, and error
 * setters and `reset`, and builds the submit and reset handlers. {@link useFormSubmission}
 * runs the submit, and {@link useFormSync} syncs the controlled `values` prop
 * during render.
 *
 * @returns The {@link FormReducerResult} consumed by the `Form` provider.
 * @internal
 */
export function useFormReducer<T extends Record<string, unknown>, O = never>({
	defaultValues,
	values: controlledValues,
	validate,
	checks: questions,
	validateOn,
	onSubmit,
	onSettled,
	onInvalidSubmit,
	onReset,
	failureMessage,
	requiredMessage = '',
	targets,
}: FormReducerOptions<T, O>): FormReducerResult {
	const initialValues = controlledValues ?? defaultValues

	const [state, dispatch] = useReducer(
		formReducer as (state: FormState<T>, action: FormAction<T>) => FormState<T>,
		undefined,
		(): FormState<T> => ({
			values: { ...initialValues },
			defaults: initialValues,
			errors: {},
			touched: {},
			external: {},
			dirty: {},
			checks: {},
			settledIssues: {},
			formError: null,
			submitted: null,
			...seedRows(initialValues, 0),
		}),
	)

	useFormSync(controlledValues, defaultValues, questions, dispatch)

	const [submitting, setSubmitting] = useState(false)

	// Counts resets for the controls that keep state about their typed text. A
	// reset that leaves a value as it was does not change the field slice.
	const [resets, setResets] = useState(0)

	// A ref, not an effect event: the reducer runs the validators during render,
	// and an effect event throws when render calls it. Synced before paint, and
	// only the dispatching handlers read it.
	const validateRef = useRef(validate)

	const questionsRef = useRef(questions)

	const requiredMessageRef = useRef(requiredMessage)

	useLayoutEffect(() => {
		validateRef.current = validate

		questionsRef.current = questions

		requiredMessageRef.current = requiredMessage
	}, [validate, questions, requiredMessage])

	// Reads the registry at the call, so a submit right after a commit sees the
	// controls of that commit.
	const readRequired = useCallback(
		(): RequiredFields => ({
			fields: targets?.getRequired() ?? NO_REQUIRED,
			issue: requiredMessageRef.current,
		}),
		[targets],
	)

	useRequiredChanges(targets, (names) =>
		dispatch({
			type: 'check-required',
			names,
			validate: validateRef.current,
			questions: questionsRef.current,
			required: readRequired(),
			validateOn,
		}),
	)

	// A stable event, so `reset` and `actions` keep one identity when the
	// consumer gives a new `onReset` on each render.
	const reportReset = useStableEvent(() => onReset?.())

	const { values, dirty: dirtyFields, touched: touchedFields, checks, formError } = state

	const refusals = useSyncExternalStore(
		targets?.subscribe ?? noopSubscribe,
		() => targets?.getRefusals() ?? NO_REFUSALS,
		() => NO_REFUSALS,
	)

	const errors = useMemo(() => mergeRefusals(state.errors, refusals), [state.errors, refusals])

	useHeldRefusals(targets, values, resets)

	const askChecks = useFormChecks(checks, submitting, dispatch)

	// The checks of the committed state, which a submit reads.
	const checksRef = useRef(checks)

	useLayoutEffect(() => {
		checksRef.current = checks
	}, [checks])

	const { settledIssues } = state

	// A check that settles while the reader is in its field changes the message
	// and `aria-invalid` with no focus move, and the bound message is not a live
	// region. Thus the form speaks the new issue of the focused field one time.
	useEffect(() => {
		const snapshot = targets?.getSnapshot()

		for (const name in settledIssues) {
			const id = snapshot?.[name]

			const control = id ? document.getElementById(id) : null

			if (control?.contains(document.activeElement)) announce(settledIssues[name] as string)
		}
	}, [settledIssues, targets])

	// The flag of a list compares the whole list, so the flags of the fields of
	// its rows do not count. A row that comes back to its place can leave one.
	const dirty = useMemo(
		() => Object.keys(dirtyFields).some((name) => Object.hasOwn(values, name)),
		[dirtyFields, values],
	)

	// Derived from the live `errors` map, which includes server / external errors
	// from `setErrors` or an `onSubmit` `{ fieldErrors }` return. The reducer
	// keeps `errors` current per `validateOn`; this reads it directly rather
	// than re-running validators.
	const valid = useMemo(() => !Object.values(errors).some(hasFormIssues), [errors])

	const touched = useMemo(() => Object.values(touchedFields).some(Boolean), [touchedFields])

	const validatingFields = useMemo(() => validatingFieldsFor(checks), [checks])

	const { rows } = state

	const rowKeys = useMemo(
		() =>
			Object.fromEntries(
				Object.entries(rows).map(([list, items]) => [list, items.map((row) => row.key)]),
			),
		[rows],
	)

	const validating = useMemo(() => Object.keys(validatingFields).length > 0, [validatingFields])

	const formState = useMemo<FormStateValue>(
		() => ({
			values,
			errors,
			touchedFields,
			dirtyFields,
			validatingFields,
			dirty,
			valid,
			touched,
			validating,
			submitting,
			formError,
			rowKeys,
		}),
		[
			values,
			errors,
			touchedFields,
			dirtyFields,
			validatingFields,
			dirty,
			valid,
			touched,
			validating,
			submitting,
			formError,
			rowKeys,
		],
	)

	// Made before the callbacks, so that `getValue` and `handleSubmit` read the
	// committed values from it.
	const store = useFormStore(formState)

	const getValue = useCallback((name: string) => readField(store.getState().values, name), [store])

	const setValue = useCallback(
		(name: string, value: unknown) => {
			dispatch({
				type: 'set-value',
				name,
				value,
				validate: validateRef.current,
				questions: questionsRef.current,
				required: readRequired(),
				validateOn,
			})
		},
		[validateOn, readRequired],
	)

	// The touched marks that wait for the end of a press. A reset drops them.
	const waitingRef = useRef(new Set<() => void>())

	const changeRows = useCallback(
		(list: string, change: FormRowChange) => {
			// The change gives the rows new names, and a waiting mark holds an old one.
			for (const mark of waitingRef.current) mark()

			dispatch({
				type: 'change-rows',
				list,
				change,
				validate: validateRef.current,
				questions: questionsRef.current,
				required: readRequired(),
				validateOn,
			})
		},
		[validateOn, readRequired],
	)

	const setTouched = useCallback(
		(names: string | readonly string[]) => {
			const waiting = waitingRef.current

			const mark = () => {
				if (!waiting.delete(mark)) return

				dispatch({
					type: 'set-touched',
					names: typeof names === 'string' ? [names] : names,
					validate: validateRef.current,
					questions: questionsRef.current,
					required: readRequired(),
					validateOn,
				})
			}

			waiting.add(mark)

			// The issue that the mark shows moves the page.
			afterPress(mark)
		},
		[validateOn, readRequired],
	)

	// Counts each write of an issue that `FormError` shows: an issue of the whole
	// form, or an issue of a field that the page does not show. `FormError` shows
	// a new alert for each write, so a screen reader speaks each write once, also
	// when the text does not change.
	const [formErrorWrites, setFormErrorWrites] = useState(0)

	// Whether a submit has failed since the last reset, as `useFormFailed` tells it.
	const failedRef = useRef(false)

	const countWrite = useCallback(
		(errors: Errors, formError: string | null) => {
			const unplaced = Object.keys(invalidFields(errors)).some(
				(name) => targets?.isShown(name) === false,
			)

			if (formError !== null || unplaced) setFormErrorWrites((count) => count + 1)
		},
		[targets],
	)

	const setErrors = useCallback(
		(fieldErrors: Record<string, string | string[] | undefined>) => {
			const errors = normalizeErrors(fieldErrors)

			dispatch({ type: 'set-errors-external', errors })

			// `FormError` shows the issue of a field only after a failed submit.
			if (failedRef.current) countWrite(errors, null)
		},
		[countWrite],
	)

	const setFormError = useCallback(
		(message: string | null) => {
			const formError = message === '' ? null : message

			dispatch({ type: 'set-form-error', formError })

			countWrite({}, formError)
		},
		[countWrite],
	)

	// Resets the store only, and leaves an in-flight submit live.
	const resetForm = useCallback(
		(nextDefaults?: Record<string, unknown>) => {
			// The caller gives up the edits now, and can unmount the form in the
			// commit of this reset.
			store.discard()

			// No `nextDefaults` resets to the defaults the reducer holds.
			dispatch({ type: 'reset', defaults: nextDefaults as T | undefined })

			failedRef.current = false

			waitingRef.current.clear()

			setResets((count) => count + 1)

			reportReset()
		},
		[store, reportReset],
	)

	const { handleSubmit, supersede, failures } = useFormSubmission({
		store,
		dispatch,
		validateRef,
		questionsRef,
		readRequired,
		checksRef,
		askChecks,
		setSubmitting,
		setErrors,
		setFormError,
		countWrite,
		failedRef,
		resetForm,
		onSubmit,
		onSettled,
		onInvalidSubmit,
		failureMessage,
		targets,
	})

	// The outside reset: the actions and the reset button. It supersedes any
	// in-flight submit. Typed wider than `T`; `FormActions.reset` carries no `T`
	// at the context level. `FormHelpers<T>` re-narrows at the consumer via
	// contravariance.
	const reset = useCallback(
		(nextDefaults?: Record<string, unknown>) => {
			supersede()

			resetForm(nextDefaults)
		},
		[supersede, resetForm],
	)

	const handleReset = useCallback(
		(event: SyntheticEvent<HTMLFormElement>) => {
			// React sends the event up the tree of components, so the reset of a
			// form in a portal also gets here. It belongs to that form.
			if (event.target !== event.currentTarget) return

			event.preventDefault()

			reset()
		},
		[reset],
	)

	const actions = useMemo<FormActions>(
		() => ({ getValue, setValue, changeRows, setErrors, setFormError, setTouched, reset }),
		[getValue, setValue, changeRows, setErrors, setFormError, setTouched, reset],
	)

	return {
		formState,
		store,
		actions,
		handleSubmit,
		handleReset,
		resets,
		failures,
		formErrorWrites,
	}
}
