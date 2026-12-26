// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { IndexStepsOptions } from '../../components/places-app/use-index-steps'
import { useIndexSteps } from '../../components/places-app/use-index-steps'
import { NOTHING_SELECTED } from '../../utilities/places-url'
import { UNITED_STATES, WORLD } from '../../utilities/places-view'
import { place } from '../fixtures'

const cream = place('cream')

const OREGON = { country: UNITED_STATES, state: 'Oregon' }

const onCream = { places: ['cream'], trips: [] }

/** The options of My places, open on its list over the world. */
function makeOptions(fields: Partial<IndexStepsOptions> = {}): IndexStepsOptions {
	return {
		listing: 'places',
		selected: NOTHING_SELECTED,
		located: [cream],
		view: WORLD,
		openRecord: vi.fn(),
		openAt: vi.fn(),
		...fields,
	}
}

describe('useIndexSteps', () => {
	it('gives the record that the reader went into, and none with no index or no such record', () => {
		const opened = (fields: Partial<IndexStepsOptions>) =>
			renderHook(() => useIndexSteps(makeOptions({ selected: onCream, ...fields }))).result.current
				.opened

		expect(opened({})).toBe(cream)

		expect(opened({ listing: null })).toBeNull()

		expect(opened({ located: [] })).toBeNull()
	})

	it('restores the view of the list on the way back', () => {
		const options = makeOptions()

		const { result, rerender } = renderHook(useIndexSteps, { initialProps: options })

		act(() => result.current.openFromList('places', cream))

		expect(options.openRecord).toHaveBeenCalledExactlyOnceWith('places', cream, 'places')

		rerender({ ...options, selected: onCream, view: OREGON })

		result.current.backToList()

		expect(options.openAt).toHaveBeenCalledExactlyOnceWith(WORLD, NOTHING_SELECTED, 'places')
	})

	// A reload on a record holds no view of the list.
	it('keeps the view of the record where the view of the list is not known', () => {
		const options = makeOptions({ selected: onCream, view: OREGON })

		renderHook(() => useIndexSteps(options)).result.current.backToList()

		expect(options.openAt).toHaveBeenCalledExactlyOnceWith(OREGON, NOTHING_SELECTED, 'places')
	})
})
