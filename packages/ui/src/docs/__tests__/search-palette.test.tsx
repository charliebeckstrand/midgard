import { act, render } from '@testing-library/react'
import MiniSearch from 'minisearch'
import { describe, expect, it, vi } from 'vitest'
import { SearchPalette } from '../search/ui/search-palette.tsx'

// The dialog of the palette removes the results on a close. The index of the
// entries stays in the module, so a new open does not make it again.

function Palette({ open }: { open: boolean }) {
	return <SearchPalette open={open} onOpenChange={() => {}} query="" onQueryChange={() => {}} />
}

describe('the index of the docs search', () => {
	it('is made at most one time, and not again for the next opens', async () => {
		const addAll = vi.spyOn(MiniSearch.prototype, 'addAll')

		const { rerender } = render(<Palette open />)

		// Another file of the worker can open the palette first in the same
		// language, and thus make the index before this test.
		const first = addAll.mock.calls.length

		expect(first).toBeLessThanOrEqual(1)

		for (const open of [false, true, false, true]) {
			await act(async () => rerender(<Palette open={open} />))
		}

		expect(addAll).toHaveBeenCalledTimes(first)
	})
})
