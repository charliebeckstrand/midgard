import '../setup/grid-modules'
import { act } from '@testing-library/react'
import type { ChangeEvent, FocusEvent, ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { useControlProps } from '../../components/control/use-control-props'
import { Field, Message } from '../../components/fieldset'
import { composeEventHandlers } from '../../core'
import { Form, FormErrorSummary, useFormActions, useFormField } from '../../modules/form'
import { Density } from '../../primitives/density/context'
import { corpus } from '../a11y/cases'
import type {
	DensitySubject,
	DisclosureSubject,
	FormFieldSubject,
	LinkSubject,
	PassthroughSubject,
	SkeletonSubject,
	TextInputSubject,
	TouchOnBlurSubject,
	WriteOnChangeSubject,
} from '../a11y/cases/types'
import {
	allBySlot,
	bySlot,
	deferred,
	fireEvent,
	getSlot,
	readDensityStep,
	renderUI,
	setupUser,
	within,
} from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'

/**
 * Capability sweeps, derived from the shared corpus: a guarantee that holds for
 * every component of a kind is asserted once here, and a new component writes a
 * column rather than a copy of the test
 * ([CONVENTIONS.md](../../../../../CONVENTIONS.md) §10.5).
 *
 * The sweeps share one file because they share one input. The corpus
 * reaches most of the component tree, so each file that imports it makes
 * another worker build that graph.
 *
 * Each sweep owns the value it passes (the id it spreads, the href it sets)
 * so an entry cannot assert something it did not render.
 */
const PASS_THROUGH_ID = 'pass-through-subject'

const LINK_HREF = '/swept-link'

const PLACEHOLDER = 'Swept placeholder'

// A real token (WCAG 1.3.5) that no subject sets on its own.
const AUTO_COMPLETE = 'bday'

// Three distinct steps, so each density leg can tell its answer from the other two.
const AMBIENT = 'lg'

const EXPLICIT = 'sm'

const FALLBACK = 'md'

const passThrough = corpus.flatMap((entry) => entry.passthrough ?? [])

const skeletons = corpus.flatMap((entry) => entry.skeleton ?? [])

const links = corpus.flatMap((entry) => entry.link ?? [])

// Two columns reuse a slot across entries (`control` for the three toggles,
// `input` for Input and TagInput), so these titles name the entry as well.
const densities = corpus.flatMap((entry) =>
	(entry.density ?? []).map((subject) => ({
		...subject,
		title: `${entry.name} (${subject.slot})`,
	})),
)

const touches = corpus.flatMap((entry) =>
	(entry.touchOnBlur ?? []).map((subject) => ({
		...subject,
		title: `${entry.name} (${subject.slot})`,
	})),
)

const writes = corpus.flatMap((entry) =>
	(entry.writeOnChange ?? []).map((subject) => ({
		...subject,
		title: `${entry.name} (${subject.slot})`,
	})),
)

const disclosures = corpus.flatMap((entry) => entry.disclosure ?? [])

// Two entries hold more than one control (`switch` holds Switch and
// SwitchChoice), so these titles name the control by its index as well.
const formFields = corpus.flatMap((entry) =>
	(entry.formField ?? []).map((subject, index) => ({
		...subject,
		title: `${entry.name} (${index + 1})`,
	})),
)

/** The error that the validator of the form-field sweep gives. */
const FIELD_ERROR = 'Fix the swept field.'

/** The field each touch-on-blur and write-on-change subject binds to. */
const FIELD = 'swept'

const textInputs = corpus.flatMap((entry) =>
	(entry.textInput ?? []).map((subject) => ({
		...subject,
		title: `${entry.name} (${subject.slot})`,
	})),
)

/** The pass-through sweep: the id it spreads reaches the subject's slot. */
const passesThrough = vi.defineHelper(({ render, slot }: PassthroughSubject) => {
	const { container } = renderUI(render({ id: PASS_THROUGH_ID }))

	expect(getSlot(container, slot)).toHaveAttribute('id', PASS_THROUGH_ID)
})

/** The skeleton sweep: the silhouette draws placeholders, and never the real component. */
const drawsSkeleton = vi.defineHelper(({ element, absentSlot, placeholders }: SkeletonSubject) => {
	const { container } = renderUI(element)

	expect(bySlot(container, absentSlot)).not.toBeInTheDocument()

	const drawn = allBySlot(container, 'placeholder')

	expect(drawn.length).toBeGreaterThan(0)

	// A silhouette whose count is part of its contract states it; the rest claim
	// only that they draw something.
	if (placeholders !== undefined) expect(drawn).toHaveLength(placeholders)
})

/**
 * The touch-on-blur sweep: the caller's `onBlur` runs, and its
 * `preventDefault()` does not skip the touched mark (CONVENTIONS.md §3.9).
 */
const touchesOnBlur = vi.defineHelper(({ render, defaultValue, slot }: TouchOnBlurSubject) => {
	const onBlur = vi.fn((event: FocusEvent<HTMLElement>) => event.preventDefault())

	const { container } = renderUI(
		<Form defaultValues={{ [FIELD]: defaultValue }}>
			{render({ name: FIELD, onBlur })}
			<FieldProbe name={FIELD} />
		</Form>,
	)

	fireEvent.blur(getSlot(container, slot))

	expect(onBlur).toHaveBeenCalledOnce()

	expect(getFieldProbe(FIELD)).toHaveAttribute('data-touched', 'true')
})

/**
 * The write-on-change sweep: the caller's `onChange` runs, and its
 * `preventDefault()` does not skip the field write (CONVENTIONS.md §3.9).
 */
const writesOnChange = vi.defineHelper(
	({ render, defaultValue, slot, kind }: WriteOnChangeSubject) => {
		const onChange = vi.fn((event: ChangeEvent<HTMLElement>) => event.preventDefault())

		const { container } = renderUI(
			<Form defaultValues={{ [FIELD]: defaultValue }}>
				{render({ name: FIELD, onChange })}
				<FieldProbe name={FIELD} />
			</Form>,
		)

		const element = getSlot(container, slot)

		if (kind === 'text') fireEvent.change(element, { target: { value: 'swept' } })
		else fireEvent.click(element)

		expect(onChange).toHaveBeenCalledOnce()

		expect(getFieldProbe(FIELD).textContent).toBe(kind === 'text' ? 'swept' : 'true')
	},
)

/**
 * The lock sweep: while a submit of its form runs, a bound control stays
 * enabled, and its change does not write its field.
 *
 * The control renders in a portal, outside the `<form>` element. The native
 * lock of the scope reads the DOM tree, so it does not reach the native
 * element of the control. So the sweep holds the lock of the control itself.
 */
const holdsWhileLocked = vi.defineHelper(
	async ({ render, defaultValue, slot, kind }: WriteOnChangeSubject) => {
		const pending = deferred()

		const { container, baseElement } = renderUI(
			<Form defaultValues={{ [FIELD]: defaultValue }} onSubmit={() => pending.promise}>
				{createPortal(render({ name: FIELD, onChange: vi.fn() }), document.body)}
				<FieldProbe name={FIELD} />
			</Form>,
		)

		const before = getFieldProbe(FIELD).textContent

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		const element = getSlot(baseElement, slot)

		expect(element.closest('form')).toBeNull()

		expect(element).toBeEnabled()

		if (kind === 'text') fireEvent.change(element, { target: { value: 'swept' } })
		else fireEvent.click(element)

		expect(getFieldProbe(FIELD).textContent).toBe(before)

		await act(async () => {
			pending.resolve()
		})
	},
)

/** The link sweep: the subject's slot becomes an anchor to the href it sets. */
const becomesLink = vi.defineHelper(({ render, slot }: LinkSubject) => {
	// `baseElement` is the document body, which holds the render container and
	// anything portaled out of it alike.
	const { baseElement } = renderUI(render(LINK_HREF))

	const anchor = getSlot(baseElement, slot)

	expect(anchor.tagName).toBe('A')

	expect(anchor).toHaveAttribute('href', LINK_HREF)
})

/**
 * Renders `element` and reads the step of its slot. The stepped classes of a
 * subject take the step of its nearest scope, and `readDensityStep` reads it.
 */
function readStep(element: ReactElement, slot: string) {
	// `baseElement` is the document body, so a portaled overlay is in reach.
	const { baseElement } = renderUI(element)

	return readDensityStep(getSlot(baseElement, slot))
}

/** An ambient scope with both channels: `data-density` for the classes, and the context for a JS reader. */
function Ambient({ children }: { children: ReactElement }) {
	return (
		<div data-density={AMBIENT}>
			<Density step={AMBIENT}>{children}</Density>
		</div>
	)
}

/** The density sweep, ambient leg: with no size, the subject takes the enclosing scope. */
const inheritsDensity = vi.defineHelper(({ render, slot }: DensitySubject) => {
	expect(readStep(<Ambient>{render()}</Ambient>, slot)).toBe(AMBIENT)
})

/** The density sweep, explicit leg: a size prop wins over the enclosing scope. */
const explicitSizeWins = vi.defineHelper(({ render, slot }: DensitySubject) => {
	expect(readStep(<Ambient>{render(EXPLICIT)}</Ambient>, slot)).toBe(EXPLICIT)
})

/** The density sweep, fallback leg: with no scope and no size, the subject is `md`. */
const fallsBackToMd = vi.defineHelper(({ render, slot }: DensitySubject) => {
	expect(readStep(render(), slot)).toBe(FALLBACK)
})

/**
 * The disclosure sweep, open leg: no part stamps `data-open` while closed, and
 * each part stamps it while open (CONVENTIONS.md §3.11).
 */
const stampsOpen = vi.defineHelper(({ render, parts }: DisclosureSubject) => {
	// `baseElement` is the document body, so a portaled part is in reach.
	const closed = renderUI(render({ open: false }))

	for (const slot of parts) {
		const part = bySlot(closed.baseElement, slot)

		if (part) expect(part, `${slot} while closed`).not.toHaveAttribute('data-open')
	}

	closed.unmount()

	const { baseElement } = renderUI(render({ open: true }))

	for (const slot of parts) {
		expect(getSlot(baseElement, slot), `${slot} while open`).toHaveAttribute('data-open')
	}
})

/**
 * The disclosure sweep, controls leg: the trigger names its panel with
 * `aria-controls` while the panel is mounted, and names nothing while it is
 * not (WAI-ARIA: the reference must resolve).
 */
const controlsPanel = vi.defineHelper(({ render, controls }: DisclosureSubject) => {
	if (!controls) throw new Error('expected a subject with controls')

	for (const open of [false, true]) {
		const view = renderUI(render({ open }))

		const panel = controls.panel(view.baseElement)

		// A trigger that mounts with its panel, such as the input of a command
		// palette, is absent while closed.
		const trigger =
			open || panel
				? getSlot(view.baseElement, controls.trigger)
				: bySlot(view.baseElement, controls.trigger)

		if (open) expect(panel, 'the panel while open').not.toBeNull()

		if (panel) expect(trigger, `open: ${open}`).toControl(panel)
		else if (trigger) expect(trigger, `open: ${open}`).not.toHaveAttribute('aria-controls')
		else expect(open).toBe(false)

		view.unmount()
	}
})

/** The disclosure sweep, disabled leg: each part that can be disabled stamps `data-disabled`. */
const stampsDisabled = vi.defineHelper(({ render, disabledParts = [] }: DisclosureSubject) => {
	const enabled = renderUI(render({ open: false }))

	for (const slot of disabledParts) {
		expect(getSlot(enabled.baseElement, slot), `${slot} while enabled`).not.toHaveAttribute(
			'data-disabled',
		)
	}

	enabled.unmount()

	const { baseElement } = renderUI(render({ open: false, disabled: true }))

	for (const slot of disabledParts) {
		expect(getSlot(baseElement, slot), `${slot} while disabled`).toHaveAttribute('data-disabled')
	}
})

/** The text-input sweep, ref leg: the ref reaches the editable element. */
const forwardsRef = vi.defineHelper(({ render, slot }: TextInputSubject) => {
	let received: HTMLElement | null = null

	const { container } = renderUI(
		render({
			ref: (element) => {
				received = element
			},
		}),
	)

	expect(received).toBe(getSlot(container, slot))
})

/** The text-input sweep, placeholder leg: the placeholder reaches the editable element. */
const passesPlaceholder = vi.defineHelper(({ render, slot }: TextInputSubject) => {
	const { container } = renderUI(render({ placeholder: PLACEHOLDER }))

	expect(getSlot(container, slot)).toHaveAttribute('placeholder', PLACEHOLDER)
})

/** The text-input sweep, disabled leg: `disabled` disables the editable element. */
const disablesInput = vi.defineHelper(({ render, slot }: TextInputSubject) => {
	const { container } = renderUI(render({ disabled: true }))

	expect(getSlot(container, slot)).toBeDisabled()
})

/** The text-input sweep, autoComplete prop leg: the token of the prop reaches the editable element. */
const passesAutoComplete = vi.defineHelper(({ render, slot }: TextInputSubject) => {
	const { container } = renderUI(render({ autoComplete: AUTO_COMPLETE }))

	expect(getSlot(container, slot)).toHaveAttribute('autocomplete', AUTO_COMPLETE)
})

/**
 * The text-input sweep, autoComplete Control leg: the token of an enclosing
 * Control reaches the editable element (WCAG 1.3.5). A field that sets its own
 * token keeps that token.
 */
const takesControlAutoComplete = vi.defineHelper(
	({ render, slot, autoComplete }: TextInputSubject) => {
		const { container } = renderUI(<Control autoComplete={AUTO_COMPLETE}>{render({})}</Control>)

		expect(getSlot(container, slot)).toHaveAttribute('autocomplete', autoComplete ?? AUTO_COMPLETE)
	},
)

/**
 * The text-input sweep, Enter leg: Enter keeps the focus in the editable
 * element. A field that blurs on Enter drops the focus to `<body>`.
 */
const keepsFocusOnEnter = vi.defineHelper(({ render, slot }: TextInputSubject) => {
	const { container } = renderUI(render({}))

	const element = getSlot(container, slot)

	act(() => element.focus())

	fireEvent.keyDown(element, { key: 'Enter' })

	expect(element).toHaveFocus()
})

/**
 * The Field of the form-field sweep, with a Message bound to `name`. With
 * `severityFromErrors`, the Field takes the `error` severity while the field
 * has errors.
 */
function SweptField({
	name,
	severityFromErrors,
	children,
}: {
	name: string
	severityFromErrors?: boolean
	children: ReactElement
}) {
	const field = useFormField(name)

	const failed = severityFromErrors && field?.errors !== undefined && field.errors.length > 0

	return (
		<Field severity={failed ? 'error' : undefined}>
			{children}
			<Message name={name} />
		</Field>
	)
}

/**
 * The form-field sweep: a refused submit, or a link of the error summary,
 * moves the focus to the Tab stop of the control. The control, or the group
 * that holds it, is invalid and has the error in its description.
 *
 * Tab is the oracle of the Tab stop: Shift+Tab from the focused element leaves
 * the control, and Tab comes back to it. A radio that is not the Tab stop of
 * its set fails, because Tab comes back to the checked radio.
 */
const focusesOnRefusedSubmit = vi.defineHelper(
	async ({ render, defaultValue, invalidFromField }: FormFieldSubject, summary: boolean) => {
		const user = setupUser()

		const { container } = renderUI(
			<Form defaultValues={{ [FIELD]: defaultValue }} validate={{ [FIELD]: () => FIELD_ERROR }}>
				{summary && <FormErrorSummary />}
				<button type="button">Before</button>
				<SweptField name={FIELD} severityFromErrors={invalidFromField}>
					{render({ name: FIELD })}
				</SweptField>
				<button type="submit">Submit</button>
			</Form>,
		)

		const submit = within(container).getByRole('button', { name: 'Submit' })

		act(() => submit.focus())

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		if (summary) {
			const summaryElement = getSlot(container, 'form-error-summary')

			fireEvent.click(within(summaryElement).getByRole('link'))
		}

		const field = getSlot(container, 'field')

		const focused = document.activeElement as HTMLElement

		expect(field.contains(focused), 'the focus is in the field').toBe(true)

		// A radio or a checkbox of a group takes the description of the Field
		// through its group, and a Rating marks its row invalid. A QueryBuilder
		// takes the description on its root fieldset, which has no explicit role.
		const holder =
			focused.closest<HTMLElement>(
				'[role="radiogroup"], [role="group"], [data-slot="query-builder"]',
			) ?? focused

		expect(holder).toHaveAccessibleDescription(expect.stringContaining(FIELD_ERROR))

		const invalid = focused.closest('[aria-invalid="true"]')

		expect(invalid !== null && field.contains(invalid), 'the control is invalid').toBe(true)

		await user.tab({ shift: true })

		expect(within(container).getByRole('button', { name: 'Before' })).toHaveFocus()

		await user.tab()

		expect(focused, 'the focused element is the Tab stop of the control').toHaveFocus()
	},
)

describe('component pass-through', () => {
	for (const subject of passThrough) {
		it(`${subject.slot} passes through HTML attributes`, () => passesThrough(subject))
	}

	// A corpus that declared nothing would sweep nothing, and say so by passing.
	it('has subjects to sweep', () => {
		expect(passThrough).not.toHaveLength(0)
	})
})

describe('component skeletons', () => {
	for (const subject of skeletons) {
		it(`${subject.absentSlot} pairs with an explicit skeleton in loading trees`, () =>
			drawsSkeleton(subject))
	}

	it('has subjects to sweep', () => {
		expect(skeletons).not.toHaveLength(0)
	})
})

describe('component links', () => {
	for (const subject of links) {
		it(`${subject.slot} renders as a link when href is provided`, () => becomesLink(subject))
	}

	it('has subjects to sweep', () => {
		expect(links).not.toHaveLength(0)
	})
})

describe('component density', () => {
	for (const subject of densities) {
		it(`${subject.title} takes the step of an ambient scope`, () => inheritsDensity(subject))

		it(`${subject.title} lets an explicit size win over an ambient scope`, () =>
			explicitSizeWins(subject))

		it(`${subject.title} takes md outside each scope`, () => fallsBackToMd(subject))
	}

	it('has subjects to sweep', () => {
		expect(densities).not.toHaveLength(0)
	})
})

describe('component text inputs', () => {
	for (const subject of textInputs) {
		if (subject.ref !== false) {
			it(`${subject.title} forwards its ref to the editable element`, () => forwardsRef(subject))
		}

		it(`${subject.title} passes through placeholder`, () => passesPlaceholder(subject))

		it(`${subject.title} disables the editable element when disabled`, () => disablesInput(subject))

		it(`${subject.title} passes through autoComplete`, () => passesAutoComplete(subject))

		it(`${subject.title} takes the autoComplete of its Control`, () =>
			takesControlAutoComplete(subject))

		it(`${subject.title} keeps focus on Enter`, () => keepsFocusOnEnter(subject))
	}

	it('has subjects to sweep', () => {
		expect(textInputs).not.toHaveLength(0)
	})
})

describe('component blur binding', () => {
	for (const subject of touches) {
		it(`${subject.title} marks its field touched when the caller's onBlur prevents the default`, () =>
			touchesOnBlur(subject))
	}

	it('has subjects to sweep', () => {
		expect(touches).not.toHaveLength(0)
	})
})

describe('component change binding', () => {
	for (const subject of writes) {
		it(`${subject.title} writes its field when the caller's onChange prevents the default`, () =>
			writesOnChange(subject))
	}

	it('has subjects to sweep', () => {
		expect(writes).not.toHaveLength(0)
	})
})

describe('component lock during a submit', () => {
	for (const subject of writes) {
		it(`${subject.title} stays enabled and does not write its field while the form submits`, () =>
			holdsWhileLocked(subject))
	}
})

describe('component form fields', () => {
	for (const subject of formFields) {
		it(`${subject.title} takes the focus on a refused submit`, () =>
			focusesOnRefusedSubmit(subject, false))

		it(`${subject.title} takes the focus from a link of the error summary`, () =>
			focusesOnRefusedSubmit(subject, true))
	}

	it('has subjects to sweep', () => {
		expect(formFields).not.toHaveLength(0)
	})
})

describe('component disclosure state', () => {
	for (const subject of disclosures) {
		it(`${subject.component} stamps data-open on each part while open`, () => stampsOpen(subject))

		if (subject.disabledParts) {
			it(`${subject.component} stamps data-disabled on each part while disabled`, () =>
				stampsDisabled(subject))
		}

		if (subject.controls) {
			it(`${subject.component} names its panel with aria-controls only while it is mounted`, () =>
				controlsPanel(subject))
		}
	}

	it('has subjects to sweep', () => {
		expect(disclosures).not.toHaveLength(0)

		expect(disclosures.filter((subject) => subject.controls)).not.toHaveLength(0)
	})
})

/** A bound input that composes its change with the default, so a caller's `preventDefault()` skips the write. */
function SkippableWrite({
	name,
	onChange,
}: {
	name: string
	onChange: (event: ChangeEvent<HTMLElement>) => void
}) {
	const field = useFormField(name)

	return (
		<input
			data-slot="skippable-write"
			value={String(field?.value ?? '')}
			onChange={composeEventHandlers(onChange, (event: ChangeEvent<HTMLInputElement>) =>
				field?.setValue(event.target.value),
			)}
		/>
	)
}

/** A bound input that writes its field but never calls the caller's `onChange`. */
function DeafWrite({ name }: { name: string }) {
	const field = useFormField(name)

	return (
		<input
			data-slot="deaf-write"
			value={String(field?.value ?? '')}
			onChange={(event) => field?.setValue(event.target.value)}
		/>
	)
}

/** A bound input that writes its field through the form actions, past the lock of a submit. */
function UnlockedWrite({ name }: { name: string }) {
	const field = useFormField(name)

	const actions = useFormActions()

	return (
		<input
			data-slot="unlocked-write"
			value={String(field?.value ?? '')}
			onChange={(event) => actions?.setValue(name, event.target.value)}
		/>
	)
}

/** A bound input that composes its blur with the default, so a caller's `preventDefault()` skips the touched mark. */
function SkippableTouch({
	name,
	onBlur,
}: {
	name: string
	onBlur: (event: FocusEvent<HTMLElement>) => void
}) {
	const field = useFormField(name)

	return (
		<input
			data-slot="skippable"
			readOnly
			value=""
			onBlur={composeEventHandlers(onBlur, () => field?.setTouched())}
		/>
	)
}

/** A bound input that marks its field touched but never calls the caller's `onBlur`. */
function DeafTouch({ name }: { name: string }) {
	const field = useFormField(name)

	return <input data-slot="deaf" readOnly value="" onBlur={() => field?.setTouched()} />
}

/**
 * A disclosure that stamps `data-open` on its trigger only, and no
 * `data-disabled` at all.
 */
function UnstampedDisclosure({ open, disabled }: { open: boolean; disabled?: boolean }) {
	return (
		<>
			<button
				type="button"
				data-slot="unstamped-trigger"
				data-open={open || undefined}
				disabled={disabled}
			>
				Open
			</button>
			{open && <div data-slot="unstamped-content">Content</div>}
		</>
	)
}

/** A control in a Field that renders no id, so the form has no element to focus. */
function UnidentifiedControl() {
	return <input aria-label="Unidentified" />
}

/**
 * A control that puts the id of its Field on a wrapper that takes the focus,
 * but is no Tab stop. It is invalid and described, so only the Tab stop leg
 * can fail it.
 */
function UntabbableWrapper({ name }: { name: string }) {
	const field = useFormField(name)

	const { id, 'aria-describedby': describedBy } = useControlProps({})

	return (
		<div
			id={id}
			tabIndex={-1}
			aria-describedby={describedBy}
			aria-invalid={field?.errors ? true : undefined}
		>
			<input aria-label="Inner" />
		</div>
	)
}

/**
 * Teeth checks: each sweep's assertion must be able to fail, or a corpus that
 * quietly stopped declaring subjects would read as green.
 *
 * Each check runs the sweep's own body on a subject built to break it, and
 * expects the body to throw. A sweep assertion that grows weaker therefore
 * fails here too.
 */
describe('capability sweeps: teeth checks', () => {
	it('fails a text input that blurs on Enter', () => {
		expect(() =>
			keepsFocusOnEnter({
				render: () => (
					<input
						data-slot="blurring"
						onKeyDown={(event) => {
							if (event.key === 'Enter') event.currentTarget.blur()
						}}
					/>
				),
				slot: 'blurring',
			}),
		).toThrow()
	})

	it('fails a control in a field that renders no id', async () => {
		for (const summary of [false, true]) {
			await expect(
				focusesOnRefusedSubmit(
					{ render: () => <UnidentifiedControl />, defaultValue: '' },
					summary,
				),
			).rejects.toThrow('the focus is in the field')
		}
	})

	it('fails a control whose focus target is no Tab stop', async () => {
		for (const summary of [false, true]) {
			await expect(
				focusesOnRefusedSubmit(
					{ render: (props) => <UntabbableWrapper {...props} />, defaultValue: '' },
					summary,
				),
			).rejects.toThrow('the focused element is the Tab stop of the control')
		}
	})

	it('fails a text input that drops the autoComplete of its Control', () => {
		expect(() =>
			takesControlAutoComplete({
				render: () => <input data-slot="tokenless" autoComplete="off" />,
				slot: 'tokenless',
			}),
		).toThrow()
	})

	it('fails a component that drops the props it is given', () => {
		expect(() =>
			passesThrough({ render: () => <div data-slot="dropping" />, slot: 'dropping' }),
		).toThrow()
	})

	it('fails a silhouette that leaks the real component', () => {
		expect(() =>
			drawsSkeleton({
				element: (
					<div data-slot="leaked">
						<div data-slot="placeholder" />
					</div>
				),
				absentSlot: 'leaked',
			}),
		).toThrow()
	})

	it('fails a silhouette that draws nothing', () => {
		expect(() => drawsSkeleton({ element: <div />, absentSlot: 'absent' })).toThrow()
	})

	it('fails a silhouette that draws the wrong count', () => {
		expect(() =>
			drawsSkeleton({
				element: <div data-slot="placeholder" />,
				absentSlot: 'absent',
				placeholders: 2,
			}),
		).toThrow()
	})

	it('fails a subject that does not become an anchor', () => {
		expect(() =>
			becomesLink({ render: () => <span data-slot="not-a-link" />, slot: 'not-a-link' }),
		).toThrow()
	})

	it('fails a subject that ignores the ambient scope', () => {
		expect(() =>
			inheritsDensity({ render: () => <div data-slot="fixed" data-density="md" />, slot: 'fixed' }),
		).toThrow()
	})

	it('fails a subject that lets the ambient scope beat its size prop', () => {
		expect(() =>
			explicitSizeWins({
				render: () => <div data-slot="ambient-only" />,
				slot: 'ambient-only',
			}),
		).toThrow()
	})

	it('fails a subject that falls back to a size other than md', () => {
		expect(() =>
			fallsBackToMd({ render: () => <div data-slot="large" data-density="lg" />, slot: 'large' }),
		).toThrow()
	})

	it('fails a control whose caller can skip the field write', () => {
		expect(() =>
			writesOnChange({
				render: (props) => <SkippableWrite {...props} />,
				defaultValue: '',
				slot: 'skippable-write',
				kind: 'text',
			}),
		).toThrow()
	})

	it('fails a control that drops the caller onChange', () => {
		expect(() =>
			writesOnChange({
				render: (props) => <DeafWrite {...props} />,
				defaultValue: '',
				slot: 'deaf-write',
				kind: 'text',
			}),
		).toThrow()
	})

	it('fails a control that writes its field while the form submits', async () => {
		await expect(
			holdsWhileLocked({
				render: (props) => <UnlockedWrite {...props} />,
				defaultValue: '',
				slot: 'unlocked-write',
				kind: 'text',
			}),
		).rejects.toThrow()
	})

	it('fails a control whose caller can skip the touched mark', () => {
		expect(() =>
			touchesOnBlur({
				render: (props) => <SkippableTouch {...props} />,
				defaultValue: '',
				slot: 'skippable',
			}),
		).toThrow()
	})

	it('fails a control that drops the caller onBlur', () => {
		expect(() =>
			touchesOnBlur({
				render: (props) => <DeafTouch {...props} />,
				defaultValue: '',
				slot: 'deaf',
			}),
		).toThrow()
	})

	it('fails a text input that keeps its ref', () => {
		expect(() =>
			forwardsRef({ render: () => <input data-slot="unreffed" />, slot: 'unreffed' }),
		).toThrow()
	})

	it('fails a text input that drops its placeholder', () => {
		expect(() =>
			passesPlaceholder({ render: () => <input data-slot="bare" />, slot: 'bare' }),
		).toThrow()
	})

	it('fails a text input that stays enabled', () => {
		expect(() =>
			disablesInput({ render: () => <input data-slot="enabled" />, slot: 'enabled' }),
		).toThrow()
	})

	it('fails an anchor that does not carry the href it was given', () => {
		expect(() =>
			becomesLink({
				render: () => (
					<a href="/elsewhere" data-slot="elsewhere">
						Elsewhere
					</a>
				),
				slot: 'elsewhere',
			}),
		).toThrow()
	})

	it('fails a disclosure part that does not stamp its open state', () => {
		expect(() =>
			stampsOpen({
				component: 'Unstamped',
				render: (props) => <UnstampedDisclosure {...props} />,
				parts: ['unstamped-trigger', 'unstamped-content'],
			}),
		).toThrow()
	})

	it('fails a disclosure part that does not stamp its disabled state', () => {
		expect(() =>
			stampsDisabled({
				component: 'Unstamped',
				render: (props) => <UnstampedDisclosure {...props} />,
				parts: ['unstamped-trigger'],
				disabledParts: ['unstamped-trigger'],
			}),
		).toThrow()
	})
})
