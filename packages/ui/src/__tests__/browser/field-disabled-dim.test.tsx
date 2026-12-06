import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Checkbox, CheckboxField } from '../../components/checkbox'
import { Control } from '../../components/control'
import { Description, Field, Fieldset, Label, Legend, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Form, FormFilters } from '../../modules/form'
import { renderUI } from '../helpers'

/**
 * The dim of each part of a disabled Field, Control, Fieldset, Form, or filter bar.
 *
 * The label, the description, and the message spread `hannou.disabled.base`, which reads the
 * disabled state of the part itself. A part is never disabled, so a disabled Field dimmed its
 * control and not its text. A disabled Fieldset dimmed its box, and each control in it dimmed a
 * second time. A Form draws no box, so its dim did not show. Each part now dims one time.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
describe('the dim of the parts of a disabled Field (real browser)', () => {
	/**
	 * The opacity that the reader sees: the product of the opacity of the part and of each ancestor.
	 * An ancestor with `display: contents` draws no box, so its opacity shows nothing.
	 */
	function seen(element: Element) {
		let opacity = 1

		for (let node: Element | null = element; node; node = node.parentElement) {
			const { display, opacity: own } = getComputedStyle(node)

			if (display !== 'contents') opacity *= Number(own)
		}

		return opacity
	}

	const parts = ['legend', 'label', 'description', 'input', 'message'] as const

	/** The seen opacity of each part that the tree renders, by its slot, or else by its tag. */
	function readDim(ui: ReactElement) {
		const { container } = renderUI(ui)

		return Object.fromEntries(
			parts.flatMap((part) => {
				const element =
					container.querySelector(`[data-slot=${part}]`) ?? container.querySelector(part)

				return element ? [[part, seen(element)]] : []
			}),
		)
	}

	const fieldParts = [
		<Label key="label">Email</Label>,
		<Description key="description">Account notices go to this address.</Description>,
		<Input key="input" />,
		<Message key="message">Enter an email.</Message>,
	]

	const at = (opacity: number) => ({
		label: opacity,
		description: opacity,
		input: opacity,
		message: opacity,
	})

	it.each<[string, ReactElement, number]>([
		['an enabled Field', <Field key="enabled">{fieldParts}</Field>, 1],
		[
			'a disabled Field',
			<Field key="field" disabled>
				{fieldParts}
			</Field>,
			0.5,
		],
		[
			'a disabled Control',
			<Control key="control" disabled>
				{fieldParts}
			</Control>,
			0.5,
		],
		[
			'a disabled Field in a disabled Control',
			<Control key="control-field" disabled>
				<Field disabled>{fieldParts}</Field>
			</Control>,
			0.5,
		],
		[
			'a Field in a disabled Form',
			<Form key="form" defaultValues={{}} disabled>
				<Field>{fieldParts}</Field>
			</Form>,
			0.5,
		],
		[
			'a Field in a disabled filter bar',
			<FormFilters key="filters" aria-label="Filters" disabled>
				<Field>{fieldParts}</Field>
			</FormFilters>,
			0.5,
		],
	])('shows each part of %s at the opacity of its state', (_, ui, opacity) => {
		expect(readDim(ui)).toEqual(at(opacity))
	})

	/**
	 * The row of a check dims its label by color, not by opacity. The row in a disabled Field shows
	 * as the row in a disabled Fieldset does, so a rule that read each disabled ancestor fails here.
	 */
	it.each<[string, ReactElement]>([
		[
			'a disabled Field',
			<Field key="field" disabled>
				<CheckboxField>
					<Checkbox />
					<Label>Subscribe</Label>
				</CheckboxField>
			</Field>,
		],
		[
			'a disabled Fieldset',
			<Fieldset key="fieldset" disabled>
				<CheckboxField>
					<Checkbox />
					<Label>Subscribe</Label>
				</CheckboxField>
			</Fieldset>,
		],
	])('keeps the label of a check row in %s at full opacity', (_, ui) => {
		expect(readDim(ui).label).toBe(1)
	})

	it.each<[string, ReactElement]>([
		[
			'a disabled Fieldset',
			<Fieldset key="fieldset" disabled>
				<Legend>Profile</Legend>
				<Field>{fieldParts}</Field>
			</Fieldset>,
		],
		[
			'a disabled Fieldset with a disabled Field',
			<Fieldset key="both" disabled>
				<Legend>Profile</Legend>
				<Field disabled>{fieldParts}</Field>
			</Fieldset>,
		],
		[
			'a Fieldset in a disabled Fieldset',
			<Fieldset key="nested" disabled>
				<Fieldset>
					<Legend>Profile</Legend>
					<Field>{fieldParts}</Field>
				</Fieldset>
			</Fieldset>,
		],
	])('dims each part of %s one time', (_, ui) => {
		expect(readDim(ui)).toEqual({ legend: 0.5, ...at(0.5) })
	})
})
