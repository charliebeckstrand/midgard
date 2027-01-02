import { expect, it } from 'vitest'
import type { RecordValues } from '../../components/edit-dialog/record-form'
import { recordChange, recordValues } from '../../components/edit-dialog/record-form'
import { makeRecord } from '../fixtures'

const record = makeRecord({ mediaCondition: 'VG+', notes: 'A gift' })

/** The change of a save after the user changed `values`. */
const change = (values: Partial<RecordValues>) =>
	recordChange({ ...recordValues(record), ...values }, record)

it('gives only the fields that the user changed', () => {
	expect(change({})).toEqual({})

	expect(change({ sleeveCondition: 'NM', notes: ' Signed ' })).toEqual({
		sleeveCondition: 'NM',
		notes: 'Signed',
	})
})

it('leaves out notes that the user did not change, also with a space at the end', () => {
	const typed = makeRecord({ notes: 'A gift\n' })

	expect(recordChange({ ...recordValues(typed), mediaCondition: 'NM' }, typed)).toEqual({
		mediaCondition: 'NM',
	})
})

it('clears the notes with an empty text', () => {
	expect(change({ notes: ' ' })).toEqual({ notes: '' })
})

it('has no change of the rating for a record with none', () => {
	const unrated = makeRecord({ rating: 0 })

	expect(recordChange(recordValues(unrated), unrated)).toEqual({})
})
