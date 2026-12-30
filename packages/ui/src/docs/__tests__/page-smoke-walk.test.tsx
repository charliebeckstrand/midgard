import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { visitTabs } from './helpers/page-smoke'

it.each([
	['load', []],
	['scan', ['mount', 'scan']],
	['click', ['mount', 'scan', 'click']],
] as const)('stops after cancellation during a page %s', async (step, expected) => {
	const controller = new AbortController()

	const reason = new Error('cancelled')

	const actions: string[] = []

	const click = () => {
		actions.push('click')

		if (step === 'click') controller.abort(reason)
	}

	const mount = () => {
		actions.push('mount')

		return render(
			<button type="button" role="tab" aria-selected="false" onClick={click}>
				Details
			</button>,
		).container
	}

	const scan = async () => {
		actions.push('scan')

		if (step === 'scan') controller.abort(reason)
	}

	if (step === 'load') controller.abort(reason)

	await expect(visitTabs(mount, scan, controller.signal)).rejects.toBe(reason)

	expect(actions).toEqual(expected)
})
