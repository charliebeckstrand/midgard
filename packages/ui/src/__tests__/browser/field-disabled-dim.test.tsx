import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Control } from '../../components/control'
import { Description, Field, Fieldset, Label, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { getSlot, renderUI } from '../helpers'

/**
 * The dim of the label, the description, and the message of a disabled Field or Control.
 *
 * The three parts spread `hannou.disabled.base`, which reads the disabled state of the part itself.
 * A part is never disabled, so a disabled Field dimmed its control and not its text. A disabled
 * Fieldset dims each part by its own opacity, so a part in it must not dim a second time.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
describe('the dim of the text of a disabled Field (real browser)', () => {
	const parts = ['label', 'description', 'message'] as const

	/** The opacity that the reader sees: the product of the opacity of the part and of each ancestor. */
	function seen(element: Element) {
		let opacity = 1

		for (let node: Element | null = element; node; node = node.parentElement) {
			opacity *= Number(getComputedStyle(node).opacity)
		}

		return opacity
	}

	function readDim(ui: ReactElement) {
		const { container } = renderUI(ui)

		return Object.fromEntries(parts.map((slot) => [slot, seen(getSlot(container, slot))]))
	}

	const fieldText = [
		<Label key="label">Email</Label>,
		<Description key="description">Account notices go to this address.</Description>,
		<Input key="input" />,
		<Message key="message">Enter an email.</Message>,
	]

	const at = (opacity: number) => ({ label: opacity, description: opacity, message: opacity })

	it.each<[string, ReactElement, number]>([
		['an enabled Field', <Field key="enabled">{fieldText}</Field>, 1],
		[
			'a disabled Field',
			<Field key="field" disabled>
				{fieldText}
			</Field>,
			0.5,
		],
		[
			'a disabled Control',
			<Control key="control" disabled>
				{fieldText}
			</Control>,
			0.5,
		],
		[
			'a Field in a disabled Fieldset',
			<Fieldset key="fieldset" disabled>
				<Field>{fieldText}</Field>
			</Fieldset>,
			0.5,
		],
		[
			'a disabled Field in a disabled Fieldset',
			<Fieldset key="both" disabled>
				<Field disabled>{fieldText}</Field>
			</Fieldset>,
			0.5,
		],
	])('shows the text of %s at the opacity of its state', (_, ui, opacity) => {
		expect(readDim(ui)).toEqual(at(opacity))
	})
})
