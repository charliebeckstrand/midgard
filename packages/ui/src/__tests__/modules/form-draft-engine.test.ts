// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { decodeDraft, encodeDraft } from '../../modules/form/engine/form-draft'

const roundTrip = (values: Record<string, unknown>) => decodeDraft(encodeDraft(values) ?? 'null')

describe('encodeDraft', () => {
	it('gives back plain values, dates, and cleared values, also in rows', () => {
		const values = {
			name: 'Oslo',
			rating: 4.5,
			open: false,
			category: null,
			day: new Date(2026, 11, 24),
			trip: undefined,
			stops: [{ day: new Date(0), address: { label: 'Main St', point: [1, 2] }, note: undefined }],
		}

		expect(roundTrip(values)).toStrictEqual(values)
	})

	it('gives back an invalid date as an invalid date', () => {
		const day = roundTrip({ day: new Date(Number.NaN) })?.day

		expect(day).toBeInstanceOf(Date)

		expect((day as Date).getTime()).toBeNaN()
	})

	it('gives back a record whose own keys look like a tag', () => {
		const values = { price: { $date: 1, label: 'a' }, other: { $undefined: { $object: 2 } } }

		expect(roundTrip(values)).toStrictEqual(values)
	})

	it('leaves out a field that text cannot hold, and keeps the others', () => {
		const file = new File(['x'], 'x.png')

		expect(
			roundTrip({
				name: 'Oslo',
				photos: [{ key: 'a' }, { file }],
				cover: { file },
				tags: new Set(['a']),
				size: Number.POSITIVE_INFINITY,
			}),
		).toStrictEqual({ name: 'Oslo' })
	})

	it('gives null when no field stays', () => {
		expect(encodeDraft({ file: new File([], 'x') })).toBeNull()

		expect(encodeDraft({})).toBeNull()
	})
})

describe('decodeDraft', () => {
	it.each(['not json', 'null', '3', '[]'])('gives null for the text %s', (text) => {
		expect(decodeDraft(text)).toBeNull()
	})
})
