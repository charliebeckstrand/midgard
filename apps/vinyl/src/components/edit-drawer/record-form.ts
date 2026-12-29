import type { RecordChange, VinylGrade, VinylRecord } from '../../types'

/**
 * What the form of a record holds, in the shapes that its controls give.
 * {@link recordChange} makes the change to the record from it. A control that
 * the reader clears gives `undefined`.
 */
export type RecordValues = {
	mediaCondition?: VinylGrade
	sleeveCondition?: VinylGrade
	notes: string
}

/** The values that the form starts with. */
export function recordValues({
	mediaCondition,
	sleeveCondition,
	notes,
}: VinylRecord): RecordValues {
	return { mediaCondition, sleeveCondition, notes: notes ?? '' }
}

/**
 * The fields that the form changes. A field that the user left stays out, so a
 * save does not undo an edit of it on Discogs.
 *
 * @param record - The record that the form started from.
 */
export function recordChange(values: RecordValues, record: VinylRecord): RecordChange {
	const before = recordValues(record)

	const names = Object.keys(values) as (keyof RecordValues)[]

	const after = { ...values, notes: values.notes.trim() }

	return Object.fromEntries(
		names.filter((name) => values[name] !== before[name]).map((name) => [name, after[name]]),
	)
}
