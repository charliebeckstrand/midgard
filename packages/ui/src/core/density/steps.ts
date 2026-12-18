/**
 * The steps of density. A density scope, the stepped Tailwind utilities, and
 * the density context all use these values.
 *
 * `sm`, `md`, and `lg` are the inner steps: a density level, and so the root
 * element and `DensityProvider`, takes one of them. `xs` and `xl` are the
 * outer steps. Only an explicit `size`, a control slot, or an inner slot sets
 * one of them.
 *
 * @internal
 */
export const densitySteps = ['xs', 'sm', 'md', 'lg', 'xl'] as const

/**
 * The class that marks each step of the root element, the scope of the app.
 * `md` is the base of each stepped class, so the root has no mark for it. A
 * scope under the root uses `data-density`. The base rules of `utilities.ts`
 * set the weights of the root step from this class.
 */
export const rootDensityClasses = {
	xs: 'density-root-xs',
	sm: 'density-root-sm',
	lg: 'density-root-lg',
	xl: 'density-root-xl',
} as const satisfies Partial<Record<DensityStep, string>>

/** A step that the root marks with a class: each step but `md`. */
export type MarkedStep = keyof typeof rootDensityClasses

/** A step of density: a value of `data-density` and of the density context. */
export type DensityStep = (typeof densitySteps)[number]

/**
 * An inner step: `sm`, `md`, or `lg`. A density level maps to one, and a scale
 * that has no outer step snaps that step to its inner neighbor.
 *
 * @internal
 */
export type InnerStep = Extract<DensityStep, 'sm' | 'md' | 'lg'>

const inner = { xs: 'sm', sm: 'sm', md: 'md', lg: 'lg', xl: 'lg' } as const satisfies Record<
	DensityStep,
	InnerStep
>

/**
 * Clamps a step to the inner steps: `xs` becomes `sm`, and `xl` becomes
 * `lg`.
 */
export function toInnerStep(step: DensityStep): InnerStep {
	return inner[step]
}

const below = { xs: 'xs', sm: 'xs', md: 'sm', lg: 'md', xl: 'lg' } as const satisfies Record<
	DensityStep,
	DensityStep
>

/**
 * The step below `step`, and `xs` for `xs`. A control slot, such as an Input
 * prefix, is a scope one step below its host ({@link slotStep}). Thus a chip or
 * an icon in the slot is one step smaller than the host.
 */
export function stepDown<S extends DensityStep>(step: S): (typeof below)[S] {
	return below[step]
}

/**
 * The step of a control slot in a scope at `step`: the step below the step of
 * the host, and `xs` for an `xs` host, because no step is below `xs`. The
 * base rules of `utilities.ts` give a slot this step in CSS. A `2xs` step for
 * the slot would add a step to the scale for one case.
 *
 * @internal
 */
export function slotStep(step: DensityStep) {
	return stepDown(step)
}

/**
 * The step of an inner slot in a scope at `step`: two steps below the host.
 * Where no step is that far below, it is `xs`. A row of chips in a
 * control slot is an inner slot. Thus the chips leave room in a frame of the
 * height of the control.
 *
 * @internal
 */
export function innerSlotStep(step: DensityStep) {
	return stepDown(stepDown(step))
}

/**
 * Reads a list with a value for each step, such as the `2,3,4` of
 * `density-p-[2,3,4]`. Five values give the steps from `xs` to `xl`. Three
 * values give `sm`, `md`, and `lg`, and each outer step takes the value of its
 * neighbor. It returns `null` for a list of another length.
 *
 * @internal
 */
export function valuesByStep(list: string): Record<DensityStep, string> | null {
	const values = list.split(',').map((value) => value.trim())

	if (values.length === densitySteps.length) {
		return Object.fromEntries(densitySteps.map((step, index) => [step, values[index]])) as Record<
			DensityStep,
			string
		>
	}

	if (values.length !== 3) return null

	const [sm, md, lg] = values as [string, string, string]

	return { xs: sm, sm, md, lg, xl: lg }
}

/**
 * Whether `value` is a step of density.
 *
 * @internal
 */
export function isDensityStep(value: unknown): value is DensityStep {
	return (densitySteps as readonly unknown[]).includes(value)
}

/**
 * Reads the step that the stepped classes give `element`, from its
 * `data-density` scopes, as the CSS does. The nearest scope with
 * a step wins, the element itself included. A control slot between the
 * element and that scope takes the slot step of it ({@link slotStep}), and a
 * slot in a slot counts once.
 *
 * @param boundary - The element where the walk stops. The walk does not read it.
 * @param outer - The step above `boundary`, which applies when no scope is below it.
 *
 * @internal
 */
export function readScopeStep<O extends DensityStep | null>(
	element: Element,
	boundary: Element | null,
	outer: O,
): DensityStep | O {
	let inSlot = false

	for (let node: Element | null = element; node && node !== boundary; node = node.parentElement) {
		const value = node.getAttribute('data-density')

		if (value === 'slot') inSlot = true
		else if (isDensityStep(value)) return inSlot ? slotStep(value) : value
	}

	return inSlot && outer !== null ? slotStep(outer) : outer
}

/** The steps that the root marks with a class. */
const markedSteps = Object.keys(rootDensityClasses) as MarkedStep[]

/**
 * Reads the step of the root element from its class. It returns `md` when the
 * root has no mark.
 */
export function readRootDensity(root: Element): DensityStep {
	return markedSteps.find((step) => root.classList.contains(rootDensityClasses[step])) ?? 'md'
}

/**
 * Writes `step` on the root element: it removes the class of each other step,
 * and it adds the class of `step`. For `md` the root keeps no mark.
 */
export function writeRootDensity(root: Element, step: DensityStep): void {
	for (const marked of markedSteps) {
		root.classList.toggle(rootDensityClasses[marked], marked === step)
	}
}
