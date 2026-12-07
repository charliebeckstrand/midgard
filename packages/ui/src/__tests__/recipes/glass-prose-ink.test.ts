// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k as card } from '../../recipes/kata/card'
import { k as columnPicker } from '../../recipes/kata/column-picker'
import { k as fieldset } from '../../recipes/kata/fieldset'
import { k as list } from '../../recipes/kata/list'
import { k as listbox } from '../../recipes/kata/listbox'
import { k as menu } from '../../recipes/kata/menu'
import { k as pdfViewer } from '../../recipes/kata/pdf-viewer'
import { k as radioCard } from '../../recipes/kata/radio-card'
import { k as stat } from '../../recipes/kata/stat'
import { k as stepper } from '../../recipes/kata/stepper'
import { k as table } from '../../recipes/kata/table'
import { k as tabs } from '../../recipes/kata/tabs'
import { k as text } from '../../recipes/kata/text'
import { iro } from '../../recipes/kiso'
import { item } from '../../recipes/kumi/item'
import { panel } from '../../recipes/kumi/panel'
import { classNames } from '../helpers/class-stops'

/**
 * Muted prose takes the default ink inside a glass parent (`iro.on.glass`), and
 * a muted rung that marks a state keeps its own ink there. The cascade itself
 * paints in `browser/iro-glass-ink.test.tsx`. This file holds each recipe that
 * inks prose to the rule, and each state off it. It reads every class string
 * that a recipe holds, because the shapes of the recipes differ.
 */

/** Every class of a recipe value, through arrays, objects, and the own keys of a function. */
function readClasses(value: unknown): string[] {
	if (typeof value === 'string') return value.split(/\s+/)

	if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return []

	return Object.values(value).flatMap(readClasses)
}

const prose = {
	'Text with the muted tone': text({ tone: 'muted' }),
	Card: card(),
	ColumnPicker: columnPicker,
	Fieldset: fieldset(),
	List: list(),
	Menu: menu(),
	'the item group': item,
	PdfViewer: pdfViewer(),
	RadioCard: radioCard,
	Stat: stat(),
	Stepper: stepper(),
	Table: table(),
	'the modal panel body': panel.slots.body,
	'the modal panel description': panel.slots.description,
} as const

const states = {
	'Listbox placeholder': listbox.placeholder,
	'Tabs item': tabs.segment.item,
} as const

const glass = classNames([iro.on.glass])

describe('the ink of muted prose on glass', () => {
	it.each(Object.keys(prose) as (keyof typeof prose)[])(
		'gives the prose of %s the glass ink',
		(name) => {
			expect(readClasses(prose[name])).toEqual(expect.arrayContaining(glass))
		},
	)

	it.each(Object.keys(states) as (keyof typeof states)[])(
		'keeps the %s off the glass ink',
		(name) => {
			const classes = readClasses(states[name])

			expect(classes).not.toHaveLength(0)

			expect(classes).not.toEqual(expect.arrayContaining(glass))
		},
	)
})
