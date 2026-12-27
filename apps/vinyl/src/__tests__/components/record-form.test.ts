import { expect, it } from 'vitest'
import type { RecordValues } from '../../components/edit-drawer/record-form'
import { RECORD_RULES, recordChange, recordValues } from '../../components/edit-drawer/record-form'
import { recordDraft } from '../../utilities/record-draft'
import { makeRecord } from '../fixtures'

const record = makeRecord({
	artist: 'Queen & David Bowie',
	artistSort: 'Queen & Bowie, David',
	artists: [
		{ id: 'queen', name: 'Queen' },
		{ id: 'bowie', name: 'David Bowie' },
	],
	releasedOn: '1981-10-26',
	purchasedOn: '2025-06-14',
	price: { amount: 18, currency: 'EUR' },
	mediaCondition: 'VG+',
	color: 'Red',
	notes: 'A gift',
	photos: [{ key: 'one', url: 'https://photos.test/one', originalUrl: 'https://photos.test/one' }],
})

/** The change of a save after the user changed `values`. */
const change = (values: Partial<RecordValues>, photos = ['one']) =>
	recordChange({ ...recordValues(record), ...values }, record, photos)

it('changes nothing when the user changes nothing', () => {
	expect({ ...recordDraft(record), ...change({}) }).toEqual(recordDraft(record))
})

it('clears each field that the user empties', () => {
	const cleared = change({
		store: ' ',
		notes: '',
		color: '',
		year: '',
		price: undefined,
		purchasedOn: undefined,
		mediaCondition: undefined,
	})

	expect(cleared).toMatchObject({
		store: undefined,
		notes: undefined,
		color: undefined,
		releasedOn: undefined,
		price: undefined,
		purchasedOn: undefined,
		mediaCondition: undefined,
	})
})

it('writes the year alone when it is not that of the day on record', () => {
	expect(change({ year: '1982' }).releasedOn).toBe('1982')
})

it('keeps the currency of the price, and takes dollars for a record with no price', () => {
	expect(change({ price: 20 }).price).toEqual({ amount: 20, currency: 'EUR' })

	const unpriced = makeRecord()

	expect(recordChange({ ...recordValues(unpriced), price: 20 }, unpriced, []).price).toEqual({
		amount: 20,
		currency: 'USD',
	})
})

it('drops the sort name and each artist that a new credit does not name', () => {
	expect(change({ artist: ' Queen ' })).toMatchObject({
		artist: 'Queen',
		artistSort: undefined,
		artists: [{ id: 'queen', name: 'Queen' }],
	})
})

it('writes each genre once, in lower case', () => {
	expect(change({ genres: ['Rock', 'rock', 'Pop'] }).genres).toEqual(['rock', 'pop'])
})

it.each([
	['', true],
	['1977', true],
	['1799', false],
	['2101', false],
	['77', false],
	['197x', false],
])('takes the year %j: %s', (year, taken) => {
	expect(RECORD_RULES.year(year) === undefined).toBe(taken)
})

it('refuses a title and an artist of spaces', () => {
	expect(RECORD_RULES.title(' ')).toBe('Enter the title.')

	expect(RECORD_RULES.artist(' ')).toBe('Enter the artist.')
})
