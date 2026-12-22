import { describe, expect, it } from 'vitest'
import { Table, TableBody, TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { k as grid } from '../../recipes/kata/grid'
import { omote } from '../../recipes/kiso/omote'
import { getSlot, renderUI, screen } from '../helpers'
import { holdRootClass } from './helpers/root-state'
import { screenshotPixels } from './helpers/screenshot-pixels'

/**
 * The parts of a Grid that float over its cells. On glass, `--surface-fill` is transparent, so a
 * part that paints only that fill shows the cells under it. Real paint, because the test reads what
 * covers the cells.
 */
describe('floating Grid parts (real browser)', () => {
	const parts: [string, unknown][] = [
		['the grown editor', grid.edit.grown],
		['a dragged row', grid.row.reorder.dragging],
		['a dragged column cell', grid.reorder.cell.base],
	]

	const hosts = { glass: omote.glass, flat: omote.bg.surface }

	/** The RGB of the center pixel of `element`. */
	async function center(element: HTMLElement) {
		const { data, width, height } = await screenshotPixels(element)

		const at = 4 * (Math.floor(height / 2) * width + Math.floor(width / 2))

		return [...data.slice(at, at + 3)]
	}

	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		describe.each(['glass', 'flat'] as const)('on a %s surface', (host) => {
			it.each(parts)('hides the cells under %s', async (_name, part) => {
				if (mode === 'dark') holdRootClass('dark')

				const { container } = renderUI(
					<>
						<div data-slot="surface" className={cn('h-10', omote.bg.surface)} />
						<div className={cn('relative h-10', hosts[host])}>
							<div className="absolute inset-0 bg-red-500" />
							<div
								data-slot="part"
								data-dragging=""
								className={cn(part as string, 'relative h-10')}
							/>
						</div>
					</>,
				)

				expect(await center(getSlot(container, 'part'))).toEqual(
					await center(getSlot(container, 'surface')),
				)
			})
		})
	})

	// A page that sets no surface fill shows each part in the fallback fill of its mode.
	it.each([
		['light', 'bg-white'],
		['dark', 'bg-zinc-950'],
	] as const)(
		'hides the cells under each part in %s on a page with no surface',
		async (mode, page) => {
			if (mode === 'dark') holdRootClass('dark')

			const { container } = renderUI(
				<>
					<div data-slot="page" className={cn('h-10', page)} />
					{parts.map(([name, part]) => (
						<div key={name} className="relative h-10">
							<div className="absolute inset-0 bg-red-500" />
							<div
								data-slot="part"
								data-dragging=""
								className={cn(part as string, 'relative h-10')}
							/>
						</div>
					))}
				</>,
			)

			const fill = await center(getSlot(container, 'page'))

			for (const part of container.querySelectorAll<HTMLElement>('[data-slot=part]')) {
				expect(await center(part)).toEqual(fill)
			}
		},
	)

	/** The computed background of the cell `name` of a striped table on a flat surface. */
	const paint = (name: string) => {
		const { backgroundColor, backgroundImage } = getComputedStyle(
			screen.getByRole('cell', { name }),
		)

		return { backgroundColor, backgroundImage }
	}

	it('keeps the stripe of the row and the tint of the range on a lifted column', () => {
		renderUI(
			<Table striped="odd">
				<TableBody>
					<TableRow>
						<TableCell>Rest</TableCell>
						<TableCell data-dragging="" className={cn(grid.reorder.cell.base)}>
							Lifted
						</TableCell>
						<TableCell data-in-range="" className={cn(grid.nav.cell)}>
							Range
						</TableCell>
						<TableCell
							data-dragging=""
							data-in-range=""
							className={cn(grid.reorder.cell.base, grid.nav.cell)}
						>
							Lifted range
						</TableCell>
					</TableRow>
				</TableBody>
			</Table>,
		)

		expect(paint('Rest').backgroundImage).toMatch(/^linear-gradient/)

		expect(paint('Lifted').backgroundImage).toBe(paint('Rest').backgroundImage)

		expect(paint('Range').backgroundColor).not.toBe(paint('Rest').backgroundColor)

		expect(paint('Lifted range')).toEqual(paint('Range'))
	})
})
