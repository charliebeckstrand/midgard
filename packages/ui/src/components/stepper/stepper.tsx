'use client'

import { useComposedRefs } from 'motion/react'
import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react'
import { useCallback, useId, useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useControllable } from '../../hooks/use-controllable'
import { useResponsiveValue } from '../../hooks/use-responsive-value'
import { useIntl } from '../../primitives/intl/context'
import { MarkScope } from '../../primitives/mark'
import type { Mount } from '../../primitives/mount'
import { k } from '../../recipes/kata/stepper'
import { Stack } from '../../structure/stack'
import { flattenFragments, isElementOfType, partitionByType } from '../../utilities/children'
import type { Responsive } from '../../utilities/responsive'
import type { StepperOrientation } from './context'
import { StepperContext } from './context'
import { stepperMessages } from './stepper-messages'
import { StepperPanels } from './stepper-panels'
import { StepperStep } from './stepper-step'

/** Props for {@link Stepper}: the controlled `value`, its `onValueChange` handler, `linear`/`orientation` modifiers, and step children. */
export type StepperProps = Omit<
	HTMLAttributes<HTMLElement>,
	'className' | 'children' | 'aria-label' | 'aria-orientation' | 'defaultValue'
> & {
	/**
	 * The ref of the step row.
	 *
	 * @remarks
	 * The row is a `role="toolbar"` `<div>` around the `<ol>` of the steps in an
	 * interactive stepper, and the `<ol>` in a display-only stepper, so the ref
	 * type is `HTMLElement`.
	 */
	ref?: Ref<HTMLElement>
	/**
	 * The accessible name of the step row. Give each stepper its own name when
	 * a page shows more than one.
	 *
	 * @defaultValue `'Steps'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * Controlled current step index. Pair it with `onValueChange`.
	 *
	 * @remarks
	 * Stepper is index-only and takes no `null`, as an exemption from
	 * CONVENTIONS §7.3. A flow always has a current step. `undefined` leaves
	 * the stepper uncontrolled.
	 */
	value?: number
	/**
	 * Initial step index when uncontrolled.
	 * @defaultValue 0
	 */
	defaultValue?: number
	/** Fires when the current step changes. */
	onValueChange?: (value: number) => void
	/**
	 * Restricts navigation to completed and current steps.
	 * @defaultValue false
	 */
	linear?: boolean
	/**
	 * The axis of the row. A per-breakpoint map sets the axis from each
	 * breakpoint, mobile-first. A single value sets it at each width. A
	 * horizontal row takes the width of its host and adds no width of its own,
	 * so give a host that fits its content, such as a popover, a width.
	 * @defaultValue 'vertical'
	 */
	orientation?: Responsive<StepperOrientation>
	/**
	 * How {@link StepperPanel}s off the current step are held.
	 *
	 * @remarks
	 * Defaults to `active`: only the current step's panel is mounted, so
	 * stepping away discards whatever it held and stepping back rebuilds it
	 * empty. A flow whose panels carry entry wants `lazy`: a form split across
	 * steps, say. It mounts each panel on its first visit, then holds it in
	 * `<Activity mode="hidden">`. That preserves its state and its DOM, so scroll
	 * position and uncontrolled inputs survive, while its effects stay torn down.
	 * `always` mounts every panel up front, paying the whole flow's first render
	 * before the first step is answered.
	 *
	 * @defaultValue 'active'
	 */
	mount?: Mount
	/**
	 * Whether the mark of the current step moves: it travels to the next
	 * current step. Set `false` to paint it at its step with no motion. Under
	 * reduced motion, it fades to the next item and does not travel.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
	/**
	 * Classes for the flex `<ol>` of the steps, in an interactive and in a
	 * display-only stepper. They merge over the classes of the list, so a class
	 * such as `px-0` replaces the padding of the list.
	 */
	className?: string
	children?: ReactNode
}

// Separates row content (steps, separators) from the panels group.
function partitionChildren(children: ReactNode): {
	rowChildren: ReactNode[]
	panelsChildren: ReactNode[]
} {
	const { matched, rest } = partitionByType(children, StepperPanels)

	return { rowChildren: rest, panelsChildren: matched }
}

/**
 * A flow of steps that shows the current step. It is controlled and indexed,
 * keyed by a numeric `value`. Partitions its children into a step row and a
 * `<StepperPanels>` group, scopes the `Mark` of the current
 * step, and shares step state via context. Each `<StepperStep>` derives its
 * completed/current/upcoming state by comparing its own index against `value`.
 *
 * @remarks
 * Client component (`'use client'`). By default the row is `vertical` at
 * each width. A per-breakpoint `orientation` makes it horizontal from a
 * breakpoint up. CSS picks the layout at each breakpoint, and the row projects
 * it onto its parts, so the server render does not shift after hydration. The
 * arrow keys read the axis that the row paints, at each key.
 * `aria-orientation` reads the same `orientation` at the viewport in
 * JavaScript (`useResponsiveValue`). When `onValueChange` is set, steps
 * render as buttons and the row is a single Tab stop with roving arrow-key
 * navigation; `linear` then disables upcoming steps. That row has
 * `role="toolbar"`. A display-only stepper (`value` with no `onValueChange` and
 * no `defaultValue`) has no controls, so its row is an `<ol>` and each step is
 * an `<li>`. A screen reader then reads it as a list of N steps.
 * `aria-label` names the row in the two forms, and only the toolbar has
 * `aria-orientation`. A consumer `onKeyDown` runs before the roving. Compose
 * `<StepperSkeleton>` in loading trees.
 */
export function Stepper({
	value,
	defaultValue,
	onValueChange,
	linear = false,
	orientation = 'vertical',
	mount = 'active',
	animate = true,
	'aria-label': ariaLabelProp,
	className,
	style,
	children,
	ref,
	onKeyDown,
	...props
}: StepperProps) {
	const intl = useIntl()

	const ariaLabel = ariaLabelProp ?? intl.formatMessage(stepperMessages.label)

	const [current = 0, setCurrent] = useControllable<number>({
		value,
		defaultValue: defaultValue ?? 0,
		onValueChange: (next) => onValueChange?.(next ?? 0),
	})

	// Steps become interactive when the flow can actually advance: an
	// uncontrolled stepper owns its own index, while a controlled one needs a
	// handler. A `value`-only stepper stays a display-only progress readout.
	const interactive = onValueChange !== undefined || defaultValue !== undefined

	// CSS picks the layout at each breakpoint, so the server render and the first
	// paint already match the viewport. Only `aria-orientation` and
	// `data-orientation` read the viewport in JavaScript.
	const resolvedOrientation = useResponsiveValue<StepperOrientation>(orientation, 'vertical')

	const { rowChildren, panelsChildren } = useMemo(() => partitionChildren(children), [children])

	// The count of steps bounds the width of the text of a horizontal step, so
	// the text of two adjacent steps cannot touch.
	const stepCount = flattenFragments(rowChildren).filter(({ node }) =>
		isElementOfType(node, StepperStep),
	).length

	const rowStyle = { ...style, '--stepper-count': stepCount } as CSSProperties

	const rowRef = useRef<HTMLDivElement>(null)

	const listRef = useRef<HTMLOListElement>(null)

	// The arrow keys follow the axis that the list paints, so they are right from the first key after hydration.
	const readPaintedOrientation = useCallback((): StepperOrientation => {
		const list = listRef.current

		return list && getComputedStyle(list).flexDirection.startsWith('row')
			? 'horizontal'
			: 'vertical'
	}, [])

	const composedRef = useComposedRefs<HTMLElement>(ref, rowRef)

	const baseId = useId()

	const handleKeyDown = useA11yRoving(rowRef, {
		itemSelector: 'button[data-slot="stepper-step"]:not(:disabled)',
		orientation: readPaintedOrientation,
		// Step row is a single Tab stop (role="toolbar"); arrows move across steps,
		// resting on the current step. Gated to interactive steppers (matching the
		// keydown below): a display-only stepper renders no step buttons, so the
		// tab-stop effect (a focusin listener and MutationObserver) would only spin.
		manageTabIndex: interactive,
		activeSelector: '[aria-current="step"]',
	})

	const hasPanels = panelsChildren.length > 0

	const contextValue = useMemo(
		() => ({
			value: current,
			onValueChange: interactive ? setCurrent : undefined,
			linear,
			baseId,
			hasPanels,
			mount,
		}),
		[current, interactive, setCurrent, linear, baseId, hasPanels, mount],
	)

	const rowClassName = cn(k({ orientation }).base, className)

	// The steps are an ordered list, so AT gives the count and the position of
	// each step. An interactive row also groups its step buttons as a toolbar,
	// which holds the list. The roving queries the buttons inside the list.
	const row = interactive ? (
		<div
			{...props}
			ref={composedRef}
			data-slot="stepper"
			style={rowStyle}
			data-orientation={resolvedOrientation}
			role="toolbar"
			aria-label={ariaLabel}
			aria-orientation={resolvedOrientation}
			// Roving takes no gate: the consumer's handler runs first, then roving.
			onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown, {
				checkForDefaultPrevented: false,
			})}
			className="w-full"
		>
			<ol ref={listRef} data-slot="stepper-list" className={rowClassName}>
				{rowChildren}
			</ol>
		</div>
	) : (
		<ol
			{...props}
			ref={composedRef}
			data-slot="stepper"
			style={rowStyle}
			data-orientation={resolvedOrientation}
			aria-label={ariaLabel}
			onKeyDown={onKeyDown}
			className={rowClassName}
		>
			{rowChildren}
		</ol>
	)

	return (
		<StepperContext value={contextValue}>
			<MarkScope animate={animate}>
				{panelsChildren.length === 0 ? (
					row
				) : (
					// The Back and Next buttons of a panel move the mark of the current step.
					<Stack gap="xl" data-slot="stepper-root" data-mark-group="">
						{row}
						{panelsChildren}
					</Stack>
				)}
			</MarkScope>
		</StepperContext>
	)
}
