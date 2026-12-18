import { act, render, screen } from '@testing-library/react'
import { useEffect, useRef, useState } from 'react'
import { describe, expect, it } from 'vitest'

// The console guard (`console-guard.ts`) fails a case in which an update lands
// outside `act`.

/** Shows "Seen" when the observer reports its element, at the time that `schedule` gives. */
function Observed({ schedule }: { schedule: (update: () => void) => void }) {
	const ref = useRef<HTMLDivElement>(null)

	const [seen, setSeen] = useState(false)

	useEffect(() => {
		const el = ref.current

		if (!el) return

		const observer = new IntersectionObserver(() => schedule(() => setSeen(true)))

		observer.observe(el)

		return () => observer.disconnect()
	}, [schedule])

	return <div ref={ref}>{seen ? 'Seen' : 'Unseen'}</div>
}

/** Runs an update at once. */
function runNow(update: () => void): void {
	update()
}

describe('StubIntersectionObserver', () => {
	it('reports in the act scope that is open, so a later update stays in it', async () => {
		// The update lands after the report, before the awaited `act` flushes.
		await act(async () => {
			render(<Observed schedule={queueMicrotask} />)
		})

		expect(screen.getByText('Seen')).toBeInTheDocument()
	})

	it('reports in an act scope of its own when no scope is open', async () => {
		render(<Observed schedule={runNow} />)

		// The report comes in a microtask after the render.
		await Promise.resolve()

		expect(screen.getByText('Seen')).toBeInTheDocument()
	})
})
