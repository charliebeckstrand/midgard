// @vitest-environment node
import type { MouseEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
	cloneTriggerWithAction,
	triggerChild,
	triggerDisclosureProps,
} from '../../primitives/trigger/trigger-element'

describe('triggerChild', () => {
	it('gives a single element child to clone', () => {
		const child = <button type="button">Open</button>

		expect(triggerChild(child)).toBe(child)
	})

	it('gives null for a Fragment child, which has no host element to clone', () => {
		expect(
			triggerChild(
				<>
					Open <span />
				</>,
			),
		).toBeNull()
	})

	it('gives null for text children', () => {
		expect(triggerChild('Open')).toBeNull()
	})
})

describe('triggerDisclosureProps', () => {
	// `aria-controls` names an element that is in the page only while the popup
	// is open.
	it('names the popup in aria-controls only while it is open', () => {
		expect(triggerDisclosureProps(true, 'menu-1', 'menu', {})['aria-controls']).toBe('menu-1')

		expect(triggerDisclosureProps(false, 'menu-1', 'menu', {})['aria-controls']).toBeUndefined()
	})

	it('stamps data-disabled only on a trigger that is disabled', () => {
		expect(triggerDisclosureProps(false, 'menu-1', 'menu', { disabled: true })).toHaveProperty(
			'data-disabled',
			'',
		)

		expect(triggerDisclosureProps(false, 'menu-1', 'menu', { disabled: false })).toHaveProperty(
			'data-disabled',
			undefined,
		)
	})
})

describe('cloneTriggerWithAction', () => {
	// The child can stop its own default action, and the part still acts.
	it('runs the action also when the onClick of the child calls preventDefault', () => {
		const action = vi.fn()

		const clone = cloneTriggerWithAction(
			<button type="button" onClick={(event) => event.preventDefault()}>
				Clear
			</button>,
			action,
		)

		const event = { defaultPrevented: false } as MouseEvent

		event.preventDefault = () => Object.assign(event, { defaultPrevented: true })

		const { onClick } = clone.props as { onClick: (event: MouseEvent) => void }

		onClick(event)

		expect(event.defaultPrevented).toBe(true)

		expect(action).toHaveBeenCalledOnce()
	})
})
