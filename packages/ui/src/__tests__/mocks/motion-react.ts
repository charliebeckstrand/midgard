import type { MotionValue } from 'motion/react'
import {
	Children,
	type ComponentType,
	createContext,
	createElement,
	forwardRef,
	isValidElement,
	type ReactNode,
	use,
	useEffect,
	useRef,
} from 'react'
import { vi } from 'vitest'
import { useMountedRef } from '../../hooks/use-mounted-ref'
import { noop } from '../../utilities/noop'

/**
 * `motion/react` mock applied globally via `setup/module-mocks.ts`.
 *
 * Replaces every animated wrapper with a plain HTML element (no animation
 * runtime required in jsdom). Animations are modeled as instant: when a
 * component's `animate` target changes, `onAnimationComplete` fires on the
 * next commit, so lifecycle gated on completion (e.g. the current primitive's
 * deferred exit unmount) proceeds deterministically. A mount from an
 * `initial` state that differs from the target fires too, on the next frame,
 * as the library animates from it, unless its `AnimatePresence` sets
 * `initial={false}`. An element that unmounts before that frame does not
 * land, because the library clears the listeners of an element that unmounts.
 */

const MOTION_PROPS = new Set([
	'animate',
	'initial',
	'exit',
	'transition',
	'variants',
	'whileTap',
	'whileHover',
	'whileFocus',
	'whileDrag',
	'whileInView',
	'layout',
	'layoutId',
	'layoutDependency',
	'transformTemplate',
	'onAnimationComplete',
	'onAnimationStart',
	'onLayoutAnimationComplete',
])

function stripMotionProps(props: Record<string, unknown>) {
	const clean: Record<string, unknown> = {}

	for (const [key, value] of Object.entries(props)) {
		if (!MOTION_PROPS.has(key)) clean[key] = value
	}

	// Surfaces the `layout` prop as `data-layout`, making the FLIP opt-in observable
	// (e.g. the grid's animated sort rows). Like the offsets below, it appears only
	// when the prop is present, and nothing asserts its absence.
	if (props.layout !== undefined) clean['data-layout'] = String(props.layout)

	// Surfaces the enter offset as `data-initial-x` / `data-initial-y`, and a whole
	// enter transform as `data-initial-transform`, making the position →
	// slide-direction mapping observable (e.g. the vertical slide of ToastAlert and
	// Drawer, the chart reference rules' value-axis rise). Harmless elsewhere: each
	// is emitted only when that `initial` value is present.
	const initial = props.initial as { x?: unknown; y?: unknown; transform?: unknown } | undefined

	if (initial?.x !== undefined) clean['data-initial-x'] = String(initial.x)

	if (initial?.y !== undefined) clean['data-initial-y'] = String(initial.y)

	if (initial?.transform !== undefined) clean['data-initial-transform'] = String(initial.transform)

	return clean
}

// Cache one component per tag. A fresh `forwardRef` on every property access
// makes `motion.div` a new component type each render; React remounts the
// subtree every render, spinning into an infinite mount loop when a child calls
// setState on mount (e.g. panel slot registration).
const components = new Map<
	string,
	ReturnType<typeof forwardRef<unknown, Record<string, unknown>>>
>()

// `motion.create(Component)` / `motion.create('tag')`: wrap the target so motion
// props are stripped and the ref reaches it, mirroring the real factory (used by
// the grid's animated row, `motion.create(TableRow)`). Cached per target so the
// wrapper's identity holds across renders, like the tag components above.
const createdComponents = new Map<
	unknown,
	ReturnType<typeof forwardRef<unknown, Record<string, unknown>>>
>()

function createMotionComponent(Component: string | ComponentType<Record<string, unknown>>) {
	let created = createdComponents.get(Component)

	if (!created) {
		created = forwardRef<unknown, Record<string, unknown>>((props, ref) =>
			createElement(Component, { ref, ...stripMotionProps(props) }),
		)

		created.displayName = `motion.create(${
			typeof Component === 'string'
				? Component
				: (Component.displayName ?? Component.name ?? 'Component')
		})`

		createdComponents.set(Component, created)
	}

	return created
}

const handler: ProxyHandler<object> = {
	get(_, tag: string) {
		// `motion.create` is the component factory, not an element tag.
		if (tag === 'create') return createMotionComponent

		let component = components.get(tag)

		if (!component) {
			component = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
				const onAnimationComplete = props.onAnimationComplete as
					| ((definition: unknown) => void)
					| undefined

				// Serialized so target identity changes across renders don't count
				// as animations; only a genuinely different target completes.
				const target = JSON.stringify(props.animate)

				// A mount from an `initial` state that differs from the target animates,
				// as in the library, unless its `AnimatePresence` sets `initial={false}`.
				const enters =
					typeof props.initial === 'object' &&
					props.initial !== null &&
					JSON.stringify(props.initial) !== target &&
					use(PresenceContext)?.initial !== false

				const prevTarget = useRef(enters ? undefined : target)

				const mounted = useMountedRef()

				useEffect(() => {
					if (prevTarget.current === target) return

					const entry = prevTarget.current === undefined

					prevTarget.current = target

					// An entrance lands on a frame, as a real one lands after its frames:
					// after each task and microtask of the open. An element that unmounts
					// before the frame does not land.
					if (!entry) onAnimationComplete?.(props.animate)
					else {
						requestAnimationFrame(() => {
							if (mounted.current) onAnimationComplete?.(props.animate)
						})
					}
				})

				const children = props.children

				const textRef = useRef<Element | null>(null)

				// A motion value child is text that Motion writes to the element, not a
				// React child. Render its value now, and write each change as the real
				// component does.
				useEffect(() => {
					if (!isMotionValue(children)) return

					return children.on('change', (latest) => {
						if (textRef.current) textRef.current.textContent = String(latest)
					})
				}, [children])

				if (!isMotionValue(children)) return createElement(tag, { ref, ...stripMotionProps(props) })

				return createElement(
					tag,
					{
						...stripMotionProps(props),
						ref: (node: Element | null) => {
							textRef.current = node

							if (typeof ref === 'function') ref(node)
							else if (ref) ref.current = node
						},
					},
					String(children.get()),
				)
			})

			component.displayName = `motion.${tag}`

			components.set(tag, component)
		}

		return component
	},
}

function isMotionValue(value: unknown): value is MotionValue {
	return typeof value === 'object' && value !== null && 'getVelocity' in value
}

const motion = new Proxy({}, handler)

// The mock `AnimatePresence` removes a child at once, so a child is present
// for its whole life and never waits to be removed. The context is `null`, as
// outside a real `AnimatePresence`, except that `initial={false}` reaches the
// children of the first render, as in the library.
const PresenceContext = createContext<{ initial?: false | string | string[] } | null>(null)

const AT_REST = { initial: false } as const

/** A presence that lost a child, and whose exit waits for {@link landPresenceExits}. */
type PendingExit = { mounted: { current: boolean }; complete: { current?: () => void } }

/** Each pending exit, in the order of the exits. */
const pendingExits: PendingExit[] = []

/**
 * Lands the exits that the mock `AnimatePresence` holds: all of them, or the
 * first `count`, in the order of the exits. Each presence that lost a keyed
 * child holds one exit, and landing it fires its `onExitComplete`, as a real
 * exit does when its last child has left. Without a call, `onExitComplete`
 * never fires. A presence that has unmounted lands nothing, so a stale exit of
 * an earlier test is dropped. Call it inside `act`.
 */
export function landPresenceExits(count?: number): void {
	const live = pendingExits.splice(0).filter((exit) => exit.mounted.current)

	const landed = live.splice(0, count ?? live.length)

	pendingExits.push(...live)

	for (const exit of landed) exit.complete.current?.()
}

/** The keys of the keyed children of a presence. */
function childKeys(children: ReactNode): Set<string> {
	return new Set(
		Children.toArray(children).flatMap((child) =>
			isValidElement(child) && child.key !== null ? [child.key] : [],
		),
	)
}

function AnimatePresence({
	children,
	initial,
	onExitComplete,
}: {
	children: ReactNode
	initial?: boolean
	onExitComplete?: () => void
}) {
	const firstRef = useRef(true)

	useEffect(() => {
		firstRef.current = false
	}, [])

	const mounted = useMountedRef()

	const keys = childKeys(children)

	const lastKeys = useRef(keys)

	const complete = useRef(onExitComplete)

	// A keyed child that this render drops holds an exit until a test lands it.
	useEffect(() => {
		complete.current = onExitComplete

		const left = [...lastKeys.current].some((key) => !keys.has(key))

		lastKeys.current = keys

		if (left && onExitComplete && !pendingExits.some((exit) => exit.complete === complete)) {
			pendingExits.push({ mounted, complete })
		}
	})

	return createElement(
		PresenceContext,
		{ value: initial === false && firstRef.current ? AT_REST : null },
		children,
	)
}

const present: [true, null] = [true, null]

function usePresence(): [true, null] {
	return present
}

function useIsPresent(): true {
	return true
}

function LayoutGroup({ children }: { children: ReactNode }) {
	return children
}

// `LazyMotion` renders its children. The mock elements run no animation, so they
// need no features, and the bundles are empty.
function LazyMotion({ children }: { children: ReactNode }) {
	return children
}

const domAnimation = {}

const domMax = {}

type MotionConfigValue = { reducedMotion: 'always' | 'never' | 'user' }

// Real motion defaults `reducedMotion` to `never`, and `MotionConfig` merges its
// props over the parent config.
const MotionConfigContext = createContext<MotionConfigValue>({ reducedMotion: 'never' })

function MotionConfig({
	children,
	...config
}: Partial<MotionConfigValue> & { children: ReactNode }) {
	const parent = use(MotionConfigContext)

	return createElement(MotionConfigContext, { value: { ...parent, ...config } }, children)
}

// One stable spy, as the real hook's `animate` is stable. A `vi.fn()` made in
// the hook was a new spy on every render, and each one stays in Vitest's
// worker-wide mock registry, which `clearMocks` walks before every test. Like
// the real `animate`, it gives a control, so a caller can set its `speed`, and
// a suite reads that control from `mock.results`.
export const animateNothing = vi.fn(() => ({ speed: 1, stop: noop }))

function useAnimate(): [{ current: null }, (...args: unknown[]) => { speed: number }] {
	return [{ current: null }, animateNothing]
}

// The real motion values, so a value an animation drives reaches what reads it,
// as the Odometer readout does. They need no animation runtime: a `set` notifies
// the subscribers at once, and a `useTransform` output follows on the next frame.
// The real `useInView` watches through the `IntersectionObserver` that the jsdom
// setup or a suite installs. The real `useComposedRefs` and the real `frame`
// scheduler need no runtime. The real `visualElementStore` holds no element,
// because the mock elements make no visual element.
const { frame, useComposedRefs, useInView, useMotionValue, useTransform, visualElementStore } =
	await vi.importActual<typeof import('motion/react')>('motion/react')

// `Reorder` renders its plain elements. The drag runs only in a real browser
// (see browser/motion/list-reorder.test.tsx), so the group and the item drop
// their reorder and drag props.
function ReorderGroup({
	as = 'ul',
	values: _values,
	onReorder: _onReorder,
	axis: _axis,
	...props
}: Record<string, unknown> & { as?: string }) {
	return createElement(as, stripMotionProps(props))
}

function ReorderItem({
	as = 'li',
	value: _value,
	dragListener: _dragListener,
	dragControls: _dragControls,
	dragConstraints: _dragConstraints,
	dragElastic: _dragElastic,
	dragTransition: _dragTransition,
	onDragStart: _onDragStart,
	onDragEnd: _onDragEnd,
	...props
}: Record<string, unknown> & { as?: string }) {
	return createElement(as, stripMotionProps(props))
}

const Reorder = { Group: ReorderGroup, Item: ReorderItem }

// The controls of a drag that never starts in jsdom.
const dragControls = { start: noop, stop: noop, cancel: noop }

function useDragControls() {
	return dragControls
}

export default {
	frame,
	Reorder,
	useDragControls,
	motion,
	AnimatePresence,
	PresenceContext,
	usePresence,
	useIsPresent,
	LayoutGroup,
	LazyMotion,
	domAnimation,
	domMax,
	MotionConfig,
	MotionConfigContext,
	useAnimate,
	useComposedRefs,
	useInView,
	useMotionValue,
	useTransform,
	visualElementStore,
}
