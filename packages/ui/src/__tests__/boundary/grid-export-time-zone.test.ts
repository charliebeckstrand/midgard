import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import { rowsToXlsxInSteps } from '../../modules/grid/engine/grid-export/excel'

/**
 * The date cells of an Excel export in a zone that is not UTC. A worker thread
 * keeps the zone of its process, so a change of `process.env.TZ` there has no
 * effect. This suite sits in `boundary/`, which the `integration` project runs
 * on forks. A fork reads a new `TZ` at once.
 */
async function dateCell(value: string): Promise<string | undefined> {
	const workbook = await rowsToXlsxInSteps(
		[{ id: 'value', title: 'Value', cell: () => null }],
		[{ value }],
	)

	const sheet = strFromU8(unzipSync(workbook)['xl/worksheets/sheet1.xml'] as Uint8Array)

	return sheet.match(/<c r="A2".*?<\/c>/)?.[0]
}

describe('the date cells of an Excel export', () => {
	it('holds the local wall time of an instant, and the day of an ISO date', async () => {
		vi.stubEnv('TZ', 'America/New_York')

		// 02:00 in UTC is 21:00 of the day before in New York.
		expect(await dateCell('2026-12-18T02:00:00Z')).toBe('<c r="A2" s="3"><v>46373.875</v></c>')

		expect(await dateCell('2026-12-18')).toBe('<c r="A2" s="2"><v>46374</v></c>')
	})

	it('keeps a day whose local midnight does not exist as a day', async () => {
		vi.stubEnv('TZ', 'America/Santiago')

		// The clock moves from 00:00 to 01:00 on this day.
		expect(new Date(2026, 8, 6).getHours()).toBe(1)

		expect(await dateCell('2026-09-06')).toBe('<c r="A2" s="2"><v>46271</v></c>')
	})
})
