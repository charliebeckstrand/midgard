import { expect, it } from 'vitest'
import type { RecordValues } from '../../components/edit-drawer/record-form'
import {
	RECORD_RULES,
	recordChange,
	recordValues,
	refusedPart,
} from '../../components/edit-drawer/record-form'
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
		color: '',
		year: '',
		price: undefined,
		purchasedOn: undefined,
		mediaCondition: undefined,
	})

	expect(cleared).toStrictEqual({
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
	expect(change({ artist: ' Queen ' })).toStrictEqual({
		artist: 'Queen',
		artistSort: undefined,
		artists: [{ id: 'queen', name: 'Queen' }],
	})
})

it('keeps the artists of a credit in a new order', () => {
	expect(change({ artist: 'David Bowie & Queen' }).artists).toEqual([
		{ id: 'bowie', name: 'David Bowie' },
		{ id: 'queen', name: 'Queen' },
	])
})

it('keeps each name of an artist that a credit names two times', () => {
	const names = [
		{ id: 'prince', name: 'Prince' },
		{ id: 'prince', name: 'Camille' },
	]

	const twice = makeRecord({ artist: 'Prince & Camille', artists: names })

	const values = { ...recordValues(twice), artist: 'Prince feat. Camille' }

	expect(recordChange(values, twice, []).artists).toEqual(names)
})

it.each([
	['shows the part of the refused field', ['year'], 'copy', 'album'],
	['shows the part of a control that cannot read its text', ['purchasedOn'], 'album', 'copy'],
	['stays on a part that holds a refused field', ['purchasedOn', 'year'], 'album', 'album'],
] as const)('%s', (_, fields, shown, part) => {
	expect(refusedPart([...fields], shown)).toBe(part)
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
