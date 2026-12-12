import type { FocusEvent, ReactNode, RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { vi } from 'vitest'
import { useStableEvent } from '../../hooks/use-stable-event'
import { noop } from '../../utilities/noop'

// Passed through unmocked: ref merging is pure React wiring with no floating
// engine behind it, so the real hook keeps its genuine semantics (memoized on
// the ref list, React 19 cleanup refs, `null` when every ref is absent).
const { useMergeRefs } =
	await vi.importActual<typeof import('@floating-ui/react')>('@floating-ui/react')

const identity = <T>(x: T) => x

type MockContext = {
	open?: boolean
	onOpenChange?: (open: boolean, ...rest: unknown[]) => void
	// The real context tracks the mounted reference/floating elements as state.
	// The position reference and the floating element stay null here (nothing
	// mounts a real floating element), which is what consumers reading
	// `context.elements.floating` expect off the browser. `domReference` holds
	// the node that `refs.setReference` gets, as in the real context.
	elements?: {
		reference: Element | null
		floating: HTMLElement | null
		domReference?: Element | null
	}
	// The real context keeps the event of the last open in `dataRef`. The mock
	// keeps it too, when the caller gives an event, as `useClick` does.
	dataRef?: RefObject<{ openEvent?: Event }>
	// The event emitter of the real context. The mock emits only `openchange`,
	// from `onOpenChange`, as the real context does.
	events?: MockEvents
}

type MockOpenChange = { open: boolean }

type MockEvents = {
	emit: (name: string, data: MockOpenChange) => void
	on: (name: string, listener: (data: MockOpenChange) => void) => void
	off: (name: string, listener: (data: MockOpenChange) => void) => void
}

function createMockEvents(): MockEvents {
	const listeners = new Map<string, Set<(data: MockOpenChange) => void>>()

	return {
		emit: (name, data) => {
			for (const listener of [...(listeners.get(name) ?? [])]) listener(data)
		},
		on: (name, listener) => {
			listeners.set(name, (listeners.get(name) ?? new Set()).add(listener))
		},
		off: (name, listener) => {
			listeners.get(name)?.delete(listener)
		},
	}
}

/**
 * The context that `useFloating` and `useFloatingRootContext` give: one emitter
 * for the mount, and an `onOpenChange` that emits `openchange` before it calls
 * the option, as the real context does. The `onOpenChange` is a stable event:
 * it keeps one identity for the mount and calls the newest option, as the
 * effect event of the real context does (CONVENTIONS §10.7).
 */
function useMockContext(options: MockContext, domReference: Element | null = null): MockContext {
	const [events] = useState(createMockEvents)

	const dataRef = useRef<{ openEvent?: Event }>({})

	const onOpenChange = useStableEvent((open: boolean, ...rest: unknown[]) => {
		const [event] = rest

		dataRef.current.openEvent = open && event instanceof Event ? event : undefined

		events.emit('openchange', { open })

		options?.onOpenChange?.(open, ...rest)
	})

	return {
		open: options?.open,
		onOpenChange,
		elements: { reference: null, floating: null, domReference },
		dataRef,
		events,
	}
}

/**
 * The `useFloating` of the mock. The node that `refs.setReference` gets is
 * state, as in the real hook, so `context.elements.domReference` holds it.
 */
function useMockFloating(options: MockContext) {
	const [domReference, setReference] = useState<Element | null>(null)

	return {
		refs: {
			setReference,
			setPositionReference: noop,
			setFloating: noop,
			reference: { current: domReference },
			floating: { current: null },
			domReference: { current: domReference },
		},
		floatingStyles: { position: 'absolute', left: 0, top: 0 },
		context: useMockContext(options, domReference),
		x: 0,
		y: 0,
		strategy: 'absolute',
		placement: 'bottom',
		middlewareData: {},
		isPositioned: true,
		update: noop,
	}
}

type MockProps = Record<string, unknown>

type MockInteraction = { reference?: MockProps; floating?: MockProps }

type MockEnabled = { enabled?: boolean }

type MockRoleOptions = MockEnabled & { role?: string }

type MockFocusManagerProps = {
	children: ReactNode
	initialFocus?: RefObject<HTMLElement | null>
}

/** `FloatingPortal`'s `root`: a node, a ref to one, or absent (render inline). @internal */
type MockPortalRoot = HTMLElement | RefObject<HTMLElement | null> | null

// Stable id stamped on the floating element by `useRole`, mirrored onto the
// reference's `aria-describedby` while open; enough to assert the tooltip's
// description relationship without a real floating engine.
const FLOATING_ID = 'floating-ui-mock-id'

/**
 * The `visibleOnly` gate of `useFocus`, which is on by default: a focus opens
 * the panel only when its target matches `:focus-visible`. A keyboard focus
 * matches, and the focus that a click gives a button does not. The
 * `:focus-visible` stub of `setup/jsdom-stubs.ts` reads the last input, as a
 * browser does.
 */
function focusVisible(event: FocusEvent): boolean {
	const target = event.target

	return !(target instanceof Element) || target.matches(':focus-visible')
}

function MockFloatingFocusManager({ children, initialFocus }: MockFocusManagerProps) {
	useEffect(() => {
		initialFocus?.current?.focus()
	}, [initialFocus])

	return children
}

/**
 * Composes a list of prop bags into one, as the `mergeProps` of
 * `@floating-ui/react` does. Handlers (`on*` keys) under the same name are
 * chained (earlier first). Each other key takes the value of the last bag that
 * has the key, also when that value is `undefined`. Callers put the props of
 * the interactions first and the props of the caller last, so a prop that the
 * caller sets wins over a prop of an interaction.
 */
function mergeProps(list: (MockProps | undefined)[]): MockProps {
	const out: MockProps = {}

	for (const props of list) {
		if (!props) continue

		for (const [key, value] of Object.entries(props)) {
			if (!key.startsWith('on')) {
				out[key] = value
			} else if (typeof value === 'function') {
				const prev = out[key] as ((...args: unknown[]) => void) | undefined
				const next = value as (...args: unknown[]) => void

				out[key] = prev
					? (...args: unknown[]) => {
							prev(...args)
							next(...args)
						}
					: next
			}
		}
	}

	return out
}

/**
 * `@floating-ui/react` mock applied globally via `setup/module-mocks.ts`.
 *
 * Provides minimal behavior for tests:
 *   - `useFloating` exposes `open` and `onOpenChange` on `context` so consumers
 *     of `useClick`/`useFocus` can wire open-on-interaction.
 *   - `useFloatingRootContext` returns the same `context` shape, for a surface
 *     that composes the interactions without a position engine (`Overlay`).
 *   - `useClick` toggles the panel, and `useFocus` opens it on a focus that
 *     matches `:focus-visible` (the default `visibleOnly` of the real hook), so
 *     a click opens no focus tooltip. `useFocus` also closes the panel on a
 *     blur, as the real hook does. Other dismissals flow through other paths
 *     (overlay signal, outside-press).
 *   - `useRole` is additive but gated on `enabled`: it emits the tooltip
 *     `aria-describedby` (reference, while open) + panel `id`/`role` (floating)
 *     only when `enabled !== false`. Every consumer that gives no role calls
 *     `useRole` with `enabled: false`, so it stays a noop for them and
 *     they keep hand-rolling their own roles; the positioning wrapper is not
 *     stamped with a duplicate role.
 *   - `useInteractions` merges interaction reference/floating prop bags (and
 *     any user-supplied props) via `mergeProps`, chaining handlers.
 *   - `floatingStyles` puts the panel at the top left of its containing block,
 *     out of the flow, as the real hook does before its first position. An
 *     open panel thus does not change the layout that it floats over, such as
 *     a focus tooltip in the row of a toolbar with More.
 *
 * Everything else (the position engine, hover, dismiss, portals) is a noop or identity
 * passthrough. Applied globally: see setup/module-mocks.ts.
 */
const floatingUIMock = {
	autoUpdate: noop,
	// The tracker of `useFloatingPanel` runs a pass before it calls `update`. The
	// mock `useFloating` starts no tracker, so nothing calls this. A browser
	// suite still needs the export, because a missing named export fails the
	// import there.
	computePosition: () =>
		Promise.resolve({ x: 0, y: 0, placement: 'bottom', strategy: 'absolute', middlewareData: {} }),
	FloatingFocusManager: MockFloatingFocusManager,
	// Honor `root` like the real portal (teleport into the given node, resolving a
	// ref); without one, render inline so content stays in the query tree. Overlays
	// that target a scoped/provider container rely on this to mount there.
	FloatingPortal: ({ children, root }: { children: ReactNode; root?: MockPortalRoot }) => {
		const node = root && 'current' in root ? root.current : root

		return node ? createPortal(children, node) : children
	},
	// Middleware are inert stubs: jsdom paints no layout, so there is nothing to
	// measure and nowhere to place against.
	autoPlacement: () => ({}),
	flip: () => ({}),
	// The middleware that would read the scroll ancestors never runs.
	getOverflowAncestors: () => [],
	hide: () => ({}),
	offset: () => ({}),
	shift: () => ({}),
	size: () => ({}),
	safePolygon: () => () => {},
	// Toggles, as the real hook does under its default `toggle: true`, and holds
	// its default `stickIfOpen: true` with it: a press closes the surface only
	// when a press opened it, so clicking a tooltip that focus or hover already
	// raised leaves it up rather than dismissing it.
	useClick: (context: MockContext, options?: MockEnabled): MockInteraction => {
		const openedByClick = useRef(false)

		if (options?.enabled === false) return {}

		return {
			reference: {
				onClick: (event: { nativeEvent: Event }) => {
					if (context?.open && !openedByClick.current) return

					const next = !context?.open

					openedByClick.current = next

					context?.onOpenChange?.(next, event.nativeEvent)
				},
			},
		}
	},
	useClientPoint: (): MockInteraction => ({}),
	useDismiss: (): MockInteraction => ({}),
	useFocus: (context: MockContext, options?: MockEnabled): MockInteraction =>
		options?.enabled === false
			? {}
			: {
					reference: {
						onFocus: (event: FocusEvent) => {
							if (!focusVisible(event)) return

							context?.onOpenChange?.(true)
						},
						// The real `useFocus` closes on a blur, so a tooltip that a focus opened
						// does not stay open after the focus moves on.
						onBlur: () => context?.onOpenChange?.(false),
					},
				},
	useHover: (): MockInteraction => ({}),
	useMergeRefs,
	useFloatingRootContext: useMockContext,
	useFloating: useMockFloating,
	useInteractions: (interactions: MockInteraction[] = []) => ({
		getReferenceProps: (userProps: MockProps = {}) =>
			mergeProps([...interactions.map((interaction) => interaction?.reference), userProps]),
		getFloatingProps: (userProps: MockProps = {}) =>
			mergeProps([...interactions.map((interaction) => interaction?.floating), userProps]),
		getItemProps: identity,
	}),
	useRole: (context: MockContext, options?: MockRoleOptions): MockInteraction =>
		options?.enabled === false
			? {}
			: {
					reference: { 'aria-describedby': context?.open ? FLOATING_ID : undefined },
					floating: { id: FLOATING_ID, role: options?.role ?? 'tooltip' },
				},
}

export default floatingUIMock
