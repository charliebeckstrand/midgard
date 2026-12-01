import { act, render } from '@testing-library/react'
import { Activity } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useMountRunner } from '../../primitives/mount/use-mount-runner'

describe('useMountRunner', () => {
	let runMounted: (work: () => void) => void = () => {}

	function Probe() {
		runMounted = useMountRunner()

		return null
	}

	const ui = (mode: 'visible' | 'hidden') => (
		<Activity mode={mode}>
			<Probe />
		</Activity>
	)

	it('runs the work at once while the effects are mounted', () => {
		render(ui('visible'))

		const work = vi.fn()

		runMounted(work)

		expect(work).toHaveBeenCalledTimes(1)
	})

	it('holds the work while a hidden Activity holds the component, and runs it in order when it shows', () => {
		const view = render(ui('visible'))

		view.rerender(ui('hidden'))

		const calls: string[] = []

		runMounted(() => calls.push('first'))

		runMounted(() => calls.push('second'))

		expect(calls).toEqual([])

		act(() => view.rerender(ui('visible')))

		expect(calls).toEqual(['first', 'second'])

		// The held work ran one time.
		view.rerender(ui('hidden'))

		view.rerender(ui('visible'))

		expect(calls).toEqual(['first', 'second'])
	})

	it('never runs the work after the unmount', () => {
		const view = render(ui('visible'))

		view.unmount()

		const work = vi.fn()

		runMounted(work)

		expect(work).not.toHaveBeenCalled()
	})
})
