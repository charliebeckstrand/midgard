import { expect, it } from 'vitest'
import type { RecordValues } from '../../components/edit-drawer/record-form'
import { recordChange, recordValues } from '../../components/edit-drawer/record-form'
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

it('clears the notes with an empty text', () => {
	expect(change({ notes: ' ' })).toEqual({ notes: '' })
})
