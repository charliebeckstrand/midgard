import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Checkbox, CheckboxField } from '../../components/checkbox'
import { Control } from '../../components/control'
import { Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Radio, RadioField } from '../../components/radio'
import { bySlot, getSlot, present, renderUI } from '../helpers'
import { acrossHover } from './helpers/across-hover'
import { holdRootClass } from './helpers/root-state'

/**
 * A Checkbox or a Radio in a validation state shows one edge, as a framed control does.
 *
 * The validation color was a ring outside the box, so the zinc border of the box showed inside
 * it. The border now takes the color, and the box paints no ring.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
describe('the border of a check control in a validation state (real browser)', () => {
	const fields = {
		Checkbox: (
			<CheckboxField>
				<Checkbox />
				<Label>Accept the terms</Label>
			</CheckboxField>
		),
		'checked Checkbox': (
			<CheckboxField>
				<Checkbox defaultChecked />
				<Label>Accept the terms</Label>
			</CheckboxField>
		),
		'indeterminate Checkbox': (
			<CheckboxField>
				<Checkbox indeterminate />
				<Label>Select all</Label>
			</CheckboxField>
		),
		Radio: (
			<RadioField>
				<Radio name="plan" value="basic" />
				<Label>Basic</Label>
			</RadioField>
		),
		'checked Radio': (
			<RadioField>
				<Radio name="plan" value="basic" defaultChecked />
				<Label>Basic</Label>
			</RadioField>
		),
	} satisfies Record<string, ReactElement>

	const severities = ['error', 'warning', 'success'] as const

	const modes = [
		['light', false],
		['dark', true],
	] as const

	/** The color of the ring that a framed control paints in the `severity`. */
	function frameColor(severity: (typeof severities)[number]) {
		const { container, unmount } = renderUI(
			<Control severity={severity}>
				<Input aria-label="Email" />
			</Control>,
		)

		const color = getComputedStyle(getSlot(container, 'control-frame')).getPropertyValue(
			'--tw-ring-color',
		)

		unmount()

		const probe = document.createElement('span')

		probe.style.color = color

		document.body.append(probe)

		const resolved = getComputedStyle(probe).color

		probe.remove()

		return resolved
	}

	const cases = Object.keys(fields).flatMap((field) =>
		severities.flatMap((severity) =>
			modes.map(([mode, dark]) => ({
				field: field as keyof typeof fields,
				severity,
				mode,
				dark,
			})),
		),
	)

	it.for(cases)(
		'a $field with the $severity severity takes the color of a framed control in $mode mode',
		async ({ field, severity, dark }) => {
			if (dark) holdRootClass('dark')

			const expected = frameColor(severity)

			const { container } = renderUI(<Control severity={severity}>{fields[field]}</Control>)

			// The wrapper of a Control has the same slot name as the box, which is a label.
			const box = present(container.querySelector('label[data-slot="control"]'), 'check box')

			// The disc of a checked Radio covers the circle and its border.
			const edge = bySlot(container, 'radio-disc') ?? box

			expect(getComputedStyle(edge).borderTopColor).toBe(expected)

			expect(getComputedStyle(box).borderTopColor).toBe(expected)

			expect(getComputedStyle(box).getPropertyValue('--tw-ring-shadow')).toBe('0 0 #0000')

			const { before, after } = await acrossHover(box, 'borderTopColor')

			expect(after).toBe(before)

			const label = await acrossHover(box, 'borderTopColor', getSlot(container, 'label'))

			expect(label.after).toBe(before)
		},
	)
})
