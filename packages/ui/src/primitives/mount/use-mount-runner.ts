'use client'

import { useEffect, useState } from 'react'

/**
 * Gives a function that runs work while the effects of the component are
 * mounted. Work that comes while they are not mounted waits, and runs, in the
 * order that it came, when the effects mount again.
 *
 * @returns The function that runs the work. It keeps its identity.
 * @remarks Use it for the settle of a promise that carries a result that must
 * not get lost. A hidden `<Activity>` cleans up the effects but keeps the
 * state, so the work runs when the content shows again. After an unmount the
 * effects do not mount again, so the work never runs. React gives no signal
 * that tells a hide from an unmount, and this rule needs none. Work that comes
 * before the first effect runs in that effect.
 * @internal
 */
export function useMountRunner(): (work: () => void) => void {
	const [{ run, mount }] = useState(createHold)

	useEffect(mount, [mount])

	return run
}

const createHold = () => {
	let mounted = false

	let held: (() => void)[] = []

	const run = (work: () => void) => {
		if (mounted) work()
		else held.push(work)
	}

	const mount = () => {
		mounted = true

		const due = held

		held = []

		for (const work of due) work()

		return () => {
			mounted = false
		}
	}

	return { run, mount }
}
