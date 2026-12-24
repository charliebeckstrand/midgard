'use client'

import type { Dispatch, RefObject, SyntheticEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { FormStore } from '../../primitives/form/context'
import type { FormFieldTargets } from '../../primitives/form/form-field-targets'
import {
	hasFieldIssues,
	invalidFields,
	isRefused,
	readSubmitResult,
	refuseUnread,
	settleSubmit,
	toError,
	validateSubmit,
} from './engine/form-submission'
import { answeredIssues, runFormOutput } from './engine/form-validate'
import type {
	Errors,
	FieldCheck,
	FieldName,
	FormAction,
	FormChecks,
	FormHelpers,
	RequiredFields,
	SchemaValidators,
	SettledCheck,
	SubmitOutcome,
	SubmitValues,
	Validators,
} from './engine/types'
import type { FormProps } from './form'
import { focusFirstControl } from './form-focus'

/** Options for {@link useFormSubmission}. @internal */
type FormSubmissionOptions<T extends Record<string, unknown>, O> = Pick<
	FormProps<T, O>,
	'onSubmit' | 'onSettled' | 'onInvalidSubmit'
> & {
	store: FormStore
	dispatch: Dispatch<FormAction<T>>
	/** The newest validators. Only the handlers read it. */
	validateRef: RefObject<Validators<T> | SchemaValidators<T, O> | undefined>
	/** The newest questions. Only the handlers read it. */
	questionsRef: RefObject<FormChecks<T> | undefined>
	/** Reads the required fields of the page. */
	readRequired: () => RequiredFields
	/** The checks of the committed state. */
	checksRef: RefObject<Record<string, FieldCheck>>
	/** Asks the open checks, and waits for their results. */
	askChecks: (open: readonly FieldCheck[]) => Promise<SettledCheck[]>
	setSubmitting: (submitting: boolean) => void
	setErrors: (errors: Record<string, string | string[] | undefined>) => void
	/** Sets the issue of the whole form, or clears it with `null`. */
	setFormError: (formError: string | null) => void
	/** Counts a write that does not go through `setErrors` or `setFormError`, when `FormError` shows one of its issues. */
	countWrite: (errors: Errors, formError: string | null) => void
	/** Whether a submit has failed since the last reset. Each failure sets it. */
	failedRef: RefObject<boolean>
	/** Resets the store only, and leaves an in-flight submit live. */
	resetForm: (nextDefaults?: Record<string, unknown>) => void
	/** The issue of the whole form after an `onSubmit` that throws. */
	failureMessage?: string
	/** The control ids of the fields. A refused submit focuses the first invalid control by them. */
	targets?: FormFieldTargets
}

/** The submit handler, the supersede action, and the failure count of {@link useFormSubmission}. @internal */
type FormSubmissionResult = {
	handleSubmit: (event: SyntheticEvent<HTMLFormElement>) => Promise<void>
	/** Discards the in-flight submit, and clears `submitting`. */
	supersede: () => void
	/** How many submit attempts have failed. A refused submit fails. So does a handler that throws, or that returns or sets a field issue or an issue of the whole form. */
	failures: number
}

/**
 * Focuses the first control of `errors`, so the reader does not stay on the
 * submit button. An `onInvalidSubmit` that moves the focus runs after
 * this and wins.
 *
 * @internal
 */
function focusInvalid(doc: Document, errors: Errors, targets: FormFieldTargets | undefined) {
	if (!targets) return

	focusFirstControl(doc, Object.keys(invalidFields(errors)), targets.getSnapshot())
}

/**
 * Drives the submit of a form. A submit validates every field, waits for the
 * open checks, runs `onSubmit`, and routes a `{ fieldErrors }` return back into
 * the error map or settles through `onSettled`. A monotonic token discards a
 * superseded in-flight submit.
 *
 * @remarks An outside reset, an unmount, and a hide by `<Activity>` each
 * supersede the current submit, and clear `submitting`.
 * A superseded handler writes no errors and clears no state. The buttons stay
 * enabled while a submit runs, so a submit that starts during another one is
 * ignored.
 * @internal
 */
export function useFormSubmission<T extends Record<string, unknown>, O = never>({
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
	failureMessage = '',
	targets,
}: FormSubmissionOptions<T, O>): FormSubmissionResult {
	const [failures, setFailures] = useState(0)

	const fail = useCallback(() => {
		failedRef.current = true

		setFailures((count) => count + 1)
	}, [failedRef])

	const reportSettled = useStableEvent((outcome: SubmitOutcome<SubmitValues<T, O>>) =>
		onSettled?.(outcome),
	)

	// The payload is built only when a callback reads it.
	const reportInvalid = useStableEvent((errors: Errors, formError: string | null) => {
		if (!onInvalidSubmit) return

		onInvalidSubmit(invalidFields(errors) as Partial<Record<FieldName<T>, string[]>>, formError)
	})

	// Monotonic token identifying the current submit. An outside reset, unmount,
	// hide, and newer submits bump it; an in-flight handler compares against it to
	// detect supersession before writing errors or clearing state.
	const tokenRef = useRef(0)

	// The token of the submit in flight, or `null`. A ref, not the store: a
	// second submit event can come before the commit that publishes `submitting`.
	const inFlightRef = useRef<number | null>(null)

	// Starts a submit: a new token, the in-flight mark, and the lock.
	const claim = useCallback(() => {
		const token = ++tokenRef.current

		inFlightRef.current = token

		setSubmitting(true)

		return token
	}, [setSubmitting])

	// Ends the current submit: clears the in-flight mark and the lock.
	const release = useCallback(() => {
		inFlightRef.current = null

		setSubmitting(false)
	}, [setSubmitting])

	const supersede = useCallback(() => {
		tokenRef.current++

		release()
	}, [release])

	// Waits for the open checks, and holds the submit from its start: the fields
	// lock, so they do not change under the checks, and the form ignores a second
	// submit. A check that fails gives no issue, because the server decides again
	// on the write. Gives `null` when a reset, an unmount, or a hide ends the wait.
	const awaitChecks = useCallback(
		async (open: ReadonlyArray<[name: string, check: FieldCheck]>) => {
			const held = claim()

			const settled = await askChecks(open.map(([, check]) => check))

			if (tokenRef.current !== held) return null

			const errors: Errors = Object.fromEntries(
				open.map(([name], index) => [name, answeredIssues(settled[index]?.result)]),
			)

			return { held, settled, errors }
		},
		[claim, askChecks],
	)

	// The cleanup supersedes the submit in full, not only the token. A hidden
	// `<Activity>` runs the cleanup and keeps the state. A superseded handler
	// clears nothing, so the form must not keep the lock of that submit.
	useEffect(() => supersede, [supersede])

	// Reports a submit that saved `values`. The store settles before the report,
	// because `onSettled` can close the form. The defaults move after it, so a
	// reset from `onSettled` still goes back to the earlier ones.
	const settleSaved = useCallback(
		(values: T, output: SubmitValues<T, O>) => {
			store.settle(values)

			reportSettled({ ok: true, values: output })

			dispatch({ type: 'save', values })
		},
		[store, reportSettled, dispatch],
	)

	// Settles a submit that saved `values` after it was superseded. The save is
	// still good when the form is gone or hidden, so a draft of these values must
	// go. Other values belong to a later edit.
	const settleLate = useCallback(
		(values: T) => {
			if (store.getState().values === values) store.settle(values)

			dispatch({ type: 'save', values })
		},
		[store, dispatch],
	)

	// Runs `onSubmit` with the output of a submit that passes, and applies its
	// outcome. `submitValues` is the values object that the submit started from,
	// and `held` the token of a submit that waited for its checks.
	const runHandler = useCallback(
		async (
			submitValues: T,
			submitOutput: SubmitValues<T, O>,
			held: number | undefined,
			doc: Document,
		) => {
			// With no handler, the passed validation is the terminal outcome.
			if (!onSubmit) {
				release()

				settleSaved(submitValues, submitOutput)

				return
			}

			const token = held ?? claim()

			// A reset from the handler of the current attempt resets the store and
			// keeps the attempt live. A handler that a newer submit or an outside
			// reset superseded resets in full, as an outside reset does, and writes
			// no errors.
			//
			// The issues that the helpers of this attempt left, kept as the store keeps
			// them: a field write merges by field, the issue of the whole form takes
			// the last write, and a reset clears both. An issue that stays when the
			// handler settles fails the attempt, as a returned issue does.
			let helperFieldErrors: Record<string, string | string[] | undefined> = {}

			let helperFormError = false

			const helpers: FormHelpers<T> = {
				setErrors: (fieldErrors) => {
					helperFieldErrors = { ...helperFieldErrors, ...fieldErrors }

					if (tokenRef.current === token) setErrors(fieldErrors)
				},
				setFormError: (message) => {
					// An empty message clears the issue, as it does in the store.
					helperFormError = message !== null && message !== ''

					if (tokenRef.current === token) setFormError(message)
				},
				reset: (nextDefaults) => {
					if (tokenRef.current !== token) supersede()

					helperFieldErrors = {}

					helperFormError = false

					resetForm(nextDefaults)
				},
			}

			// Writes the issues of a failed attempt. The write flushes with the end of
			// the lock, so the focus lands on a control that already shows its error
			// and is not read-only, as on a refused submit. The later `done` call then
			// changes nothing.
			const failAttempt = (write: () => void) => {
				flushSync(() => {
					write()

					fail()

					release()
				})

				focusInvalid(doc, store.getState().errors, targets)
			}

			// A reset, an unmount, a hide, or a newer submit supersedes the submit, and
			// the handler then writes nothing to the form.
			const applyOutcome = (raw: unknown) => {
				const { fieldErrors, formError, failed, saved } = readSubmitResult(raw, {
					fieldErrors: helperFieldErrors,
					formError: helperFormError,
				})

				if (tokenRef.current !== token) {
					if (saved) settleLate(submitValues)

					return
				}

				// Applies the returned entries. This also clears each field whose entry
				// has no issue.
				const write = () => {
					if (fieldErrors) setErrors(fieldErrors)

					if (formError !== null) setFormError(formError)
				}

				// A failed attempt is mid-flow, and `onSettled` does not fire.
				if (failed) {
					failAttempt(write)

					return
				}

				write()

				// The outcome carries the values that `onSubmit` got, not the values
				// after a reset or a write while the handler waited.
				if (saved) settleSaved(submitValues, submitOutput)
			}

			const applyError = (error: unknown) => {
				if (tokenRef.current !== token) return

				// An issue that the handler set before the throw says more than the
				// default message, so it stays.
				const explained = helperFormError || hasFieldIssues(helperFieldErrors)

				failAttempt(() => {
					if (!explained) setFormError(failureMessage)
				})

				// Last, so a reset or an issue from `onSettled` wins.
				reportSettled({ ok: false, error: toError(error) })
			}

			await settleSubmit(
				async () => {
					let raw: unknown

					try {
						raw = await onSubmit(submitOutput, helpers)
					} catch (error) {
						applyError(error)

						return
					}

					// Outside the `try`, so a throw from `onSettled` does not report the
					// attempt again as a failure.
					applyOutcome(raw)
				},
				() => {
					// Clear `submitting` only for the un-superseded submit.
					if (tokenRef.current === token) release()
				},
			)
		},
		[
			store,
			onSubmit,
			setErrors,
			setFormError,
			claim,
			release,
			resetForm,
			supersede,
			fail,
			failureMessage,
			reportSettled,
			settleSaved,
			settleLate,
			targets,
		],
	)

	const handleSubmit = useCallback(
		async (event: SyntheticEvent<HTMLFormElement>) => {
			// React sends the event up the tree of components, so the submit of a
			// form in a portal also gets here. It belongs to that form.
			if (event.target !== event.currentTarget) return

			event.preventDefault()

			// The buttons stay enabled while a submit runs, so a second click or an
			// Enter in a field can start a submit here. The first submit continues.
			if (inFlightRef.current !== null) return

			const submitValues = store.getState().values as T

			// Read before the handler runs: React clears `currentTarget` after the
			// event, and a returned issue moves the focus after an `await`.
			const doc = event.currentTarget.ownerDocument

			// A refused submit never reaches `onSubmit`, so no other callback fires.
			// Without this report the caller cannot tell a refused submit from a
			// submit that never happened.
			//
			// The refusal flushes, so the focus move and the report come after the
			// commit that marks the fields. On the first refused submit, nothing
			// carries `aria-invalid` until this dispatch commits, and the focus must
			// land on a control that already shows its error. Only the refusal pays
			// the synchronous render.
			const refuse = (errors: Errors, formError: string | null, write: FormAction<T>) => {
				flushSync(() => {
					dispatch(write)

					countWrite(errors, formError)

					fail()

					// Ends the hold of a submit that waited for its checks.
					release()
				})

				focusInvalid(doc, errors, targets)

				reportInvalid(errors, formError)
			}

			// Read one time: the prop can change while the submit waits, and the output
			// comes from the map that passed the values.
			const validate = validateRef.current

			const validation = validateSubmit(
				validate,
				questionsRef.current,
				checksRef.current,
				submitValues,
				readRequired(),
			)

			const { errors, formError } = refuseUnread(validation, targets?.getRefusals())

			const write: FormAction<T> = {
				type: 'submit-validate',
				...validation,
				values: submitValues,
				formError,
			}

			if (isRefused(errors, formError)) {
				refuse(errors, formError, write)

				return
			}

			// The submit clears the issue of the whole form of the last attempt.
			dispatch(write)

			const open = Object.entries(validation.checks).filter(
				([, check]) => check.result === undefined,
			)

			// A submit with no open check stays in this task.
			const waited = open.length > 0 ? await awaitChecks(open) : undefined

			if (waited === null) return

			if (waited && isRefused(waited.errors, null)) {
				refuse(waited.errors, null, { type: 'settle-checks', settled: waited.settled })

				return
			}

			// A submit that passes has an output: the values, or the output of a schema.
			const submitOutput = runFormOutput(validate, submitValues) as SubmitValues<T, O>

			await runHandler(submitValues, submitOutput, waited?.held, doc)
		},
		[
			store,
			dispatch,
			validateRef,
			questionsRef,
			readRequired,
			checksRef,
			awaitChecks,
			runHandler,
			countWrite,
			release,
			fail,
			reportInvalid,
			targets,
		],
	)

	return { handleSubmit, supersede, failures }
}
