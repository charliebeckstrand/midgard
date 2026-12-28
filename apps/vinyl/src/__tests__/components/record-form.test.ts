import { expect, it } from 'vitest'
import type { RecordValues } from '../../components/edit-drawer/record-form'
import { recordChange, recordValues } from '../../components/edit-drawer/record-form'
import { makeRecord } from '../fixtures'

const record = makeRecord({
	purchasedOn: '2025-06-14',
	price: { amount: 18, currency: 'EUR' },
	mediaCondition: 'VG+',
	notes: 'A gift',
	store: 'Amoeba',
	photos: [{ key: 'one', url: 'https://photos.test/one', originalUrl: 'https://photos.test/one' }],
})

/** The change of a save after the user changed `values`. */
const change = (values: Partial<RecordValues>, photos = ['one']) =>
	recordChange({ ...recordValues(record), ...values }, record, photos)

it('gives only the fields that the user changed', () => {
	expect(change({})).toEqual({})

	expect(change({ store: 'Rough Trade', price: 20 })).toEqual({
		store: 'Rough Trade',
		price: { amount: 20, currency: 'EUR' },
	})

	expect(change({}, ['two', 'one'])).toEqual({ photos: ['two', 'one'] })
})

it('clears each field that the user empties', () => {
	const cleared = change({
		store: ' ',
		notes: '',
		price: undefined,
		purchasedOn: undefined,
		mediaCondition: undefined,
	})

	expect(cleared).toStrictEqual({
		store: undefined,
		notes: undefined,
		price: undefined,
		purchasedOn: undefined,
		mediaCondition: undefined,
	})
})

it('keeps the currency of the price, and takes dollars for a record with no price', () => {
	expect(change({ price: 20 }).price).toEqual({ amount: 20, currency: 'EUR' })

	const unpriced = makeRecord()

	expect(recordChange({ ...recordValues(unpriced), price: 20 }, unpriced, []).price).toEqual({
		amount: 20,
		currency: 'USD',
	})
})
