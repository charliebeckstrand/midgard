import type { ReactNode } from 'react'
import { Suspense, use, useEffect, useRef, useState } from 'react'
import { Stack } from 'ui/structure/stack'
import { requestIdle } from '../../../utilities/idle.ts'
import { noop } from '../../../utilities/noop.ts'
import { FALLBACK_DELAY_MS } from '../idle.ts'

/** A promise, and the function that resolves it. */
type Signal = {
	done: Promise<void>
	/** Whether the promise resolved. */
	sent: boolean
	send: () => void
}

function createSignal(): Signal {
	let resolve = noop

	const done = new Promise<void>((settle) => {
		resolve = settle
	})

	const signal: Signal = {
		done,
		sent: false,
		send: () => {
			signal.sent = true

			// `use` reads the status, so a render after this does not suspend, not even for a microtask.
			Object.assign(done, { status: 'fulfilled' })

			resolve()
		},
	}

	return signal
}

/** The state of an island. */
type Gate = {
	/** Whether the island is within one screen of the view. */
	near: boolean
	/** Whether the island held its hydration one time. */
	held: boolean
	/** The turn of the island. */
	open: Signal
	/** The first mount of its content. */
	mounted: Signal
}

function createGate(): Gate {
	return { near: false, held: false, open: createSignal(), mounted: createSignal() }
}

/** The islands that wait for their turn, in the order of the page. */
const waiting = new Set<Gate>()

let running = false

/**
 * Hydrates the islands that wait, one at a time: first those near the view,
 * and then the others in idle time. React hydrates the boundaries that resolve
 * together in one commit, and so in one long task. Each island thus waits for
 * the island before it, and the browser can paint and take input between two.
 */
async function hydrateInTurn(): Promise<void> {
	if (running) return

	running = true

	const findNear = () => [...waiting].find(({ near }) => near)

	while (waiting.size > 0) {
		if (!findNear())
			await new Promise<unknown>((resolve) => requestIdle(resolve, FALLBACK_DELAY_MS))

		const [first] = waiting

		const gate = findNear() ?? first

		// Each island that waited left the page in the idle time.
		if (!gate) break

		waiting.delete(gate)

		gate.open.send()

		await gate.mounted.done
	}

	running = false
}

/**
 * Suspends the first time that React hydrates the island, so React keeps the
 * server HTML and does no work for it. React asks again when the turn of the
 * island comes. It also asks when the reader points at the island, focuses it,
 * or clicks it, and when a context above it changes. The second ask thus opens
 * the island. A press opens it at the first ask too: React hydrates the island
 * in the event of the press, and drops the event when the island suspends.
 *
 * Only a hydration finds the island in {@link waiting}. The server runs no
 * effect, and a client render mounts the content before the effect of
 * {@link ExampleIsland}. A page that opens from a link thus shows all of its
 * examples at once.
 */
function Hold({ gate, children }: { gate: Gate; children: ReactNode }) {
	useEffect(() => gate.mounted.send(), [gate])

	if (waiting.has(gate) && !gate.held && !(window.event instanceof UIEvent)) gate.held = true
	else gate.open.send()

	// A component that suspended in `use` calls it in each later render too.
	if (gate.held) use(gate.open.done)

	return children
}

/**
 * The root of one example, which hydrates on its own. The server renders each
 * example to HTML. The browser hydrates the examples near the view first, and
 * then the others in idle time ({@link hydrateInTurn}). An example that the
 * reader uses hydrates at once ({@link Hold}).
 *
 * @remarks
 * The state of an example goes inside its island. An update of the props of
 * the island before it hydrates makes React drop the server HTML.
 */
export function ExampleIsland({ children }: { children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null)

	const [gate] = useState(createGate)

	useEffect(() => {
		const island = ref.current

		if (!island || gate.mounted.sent) return

		const observer = new IntersectionObserver(
			(entries) => {
				gate.near = entries.some((entry) => entry.isIntersecting)

				if (gate.near) observer.disconnect()

				void hydrateInTurn()
			},
			{ rootMargin: '100% 0px' },
		)

		observer.observe(island)

		waiting.add(gate)

		return () => {
			observer.disconnect()

			waiting.delete(gate)

			// An island that leaves the page in its turn holds no other island back.
			if (gate.open.sent) gate.mounted.send()
		}
	}, [gate])

	return (
		<Stack ref={ref} gap="sm" data-slot="example">
			<Suspense>
				<Hold gate={gate}>{children}</Hold>
			</Suspense>
		</Stack>
	)
}
