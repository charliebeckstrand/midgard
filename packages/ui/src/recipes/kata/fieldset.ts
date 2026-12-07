/**
 * Fieldset kata: the unit of `<Fieldset>` and the form-field primitives.
 * `legend`, `label`, `description`, and `message` take the text step of their
 * nearest density scope through `dan.text.body`. The `as` axis of `label` gives the
 * element of the label, and the `severity` axis of `message` gives the
 * error/warning/success color. The `field` slot threads the disabled state
 * down to its parts.
 */
import { defineKata } from '../../core/recipe'
import { dan, hannou, iro, narabi } from '../kiso'

const { cursor } = hannou
const { text } = iro
const { field } = narabi

// Each part dims itself one time, and the Fieldset does not dim its box. A dim on the box would
// stack on the dim of each control in it, and a Form draws no box (`contents`), so its dim did not
// show. The label, the description, and the message are never disabled themselves, so they read the
// disabled state of their Field or Control, which a disabled Fieldset or Form also disables. The
// cascade disables each Field in a disabled one, so a Field with no `data-disabled` there is the
// row of a check, a radio, or a switch. That row dims its label by color (`hannou.fg.disabled`),
// so the rule skips its parts.
const dim =
	'[:is([data-slot=field],[data-slot=control])[data-disabled]_&:not([data-slot=field]:not([data-disabled])_*)]:opacity-50'

export const k = defineKata({
	base: [dan.space.fieldset.legend],
	slots: {
		legend: [dan.text.body, 'font-semibold', text.default, '[fieldset:disabled>&]:opacity-50'],
		field: [...field, 'data-disabled:cursor-not-allowed'],
		// A `<label>` takes the press and passes it to its control, so it has the pointer and does not
		// select its text. A `<span>` caption takes no press, so it has neither. The label of a
		// read-only control shows the default cursor, because the press changes nothing. The control
		// is a sibling of the label, so the rule reads the Field. It sits in `:where()` (`in-[…]`), as
		// in `hannou.cursor`, so the disabled rule replaces it.
		label: {
			base: ['flex w-fit', text.default, dan.text.body, dim],
			as: {
				label: [
					'select-none',
					...cursor,
					'[:is([data-slot=field],[data-slot=control])[data-disabled]_&]:cursor-not-allowed',
					'in-[[data-slot=field]:has([aria-readonly=true],[data-readonly],[readonly])]:cursor-default',
				],
				span: [],
			},
		},
		description: [text.muted, iro.on.glass, dan.text.body, dim],
		message: {
			base: [dan.text.body, dim],
			severity: {
				error: text.error,
				warning: text.warning,
				success: text.success,
			},
		},
	},
	defaults: { as: 'label', severity: 'error' },
})
