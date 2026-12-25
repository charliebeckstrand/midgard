import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Combobox, ComboboxOption } from '../../../components/combobox'
import { Field, Label } from '../../../components/fieldset'
import { Input } from '../../../components/input'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersRow,
	FormFiltersSkeleton,
} from '../../../modules/form'
import { getSlot, renderUI } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A `stack` bar is a row from the `sm` breakpoint. In a row, a Clear button with
 * no label must line up with the controls, not with the labels above them. The
 * viewport sits between `sm` (640px) and `md` (768px), where the axis and the
 * alignment of the bar once flipped at two different breakpoints.
 */
describe('FormFilters stack alignment (real browser)', () => {
	beforeAll(() => page.viewport(700, 600))

	it('puts a label-less Clear on the bottom edge of the controls', () => {
		const { container } = renderUI(
			// A Clear shows only while a field holds a value.
			<FormFilters aria-label="Filters" value={{ search: 'a' }}>
				<FormFiltersBar>
					<FormFiltersRow>
						<Field>
							<Label>Search</Label>
							<Input name="search" placeholder="Search" />
						</Field>
					</FormFiltersRow>
					<FormFiltersClear>Clear</FormFiltersClear>
				</FormFiltersBar>
			</FormFilters>,
		)

		const input = getSlot(container, 'control-frame')

		const clear = getSlot(container, 'form-filters-clear')

		expect(clear.getBoundingClientRect().bottom).toBeNear(
			input.getBoundingClientRect().bottom,
			PIXEL,
		)
	})

	it('gives the fields the full bar until Clear appears', async () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters">
				<FormFiltersBar>
					<FormFiltersRow>
						<Field>
							<Label>Search</Label>
							<Input name="search" placeholder="Search" />
						</Field>
					</FormFiltersRow>
					<FormFiltersClear>Clear</FormFiltersClear>
				</FormFiltersBar>
			</FormFilters>,
		)

		const bar = getSlot(container, 'form-filters-bar')

		const input = getSlot(container, 'control-frame')

		expect(input.getBoundingClientRect().width).toBeNear(bar.getBoundingClientRect().width, PIXEL)

		await page.getByRole('textbox').fill('a')

		expect(input.getBoundingClientRect().width).toBeLessThan(bar.getBoundingClientRect().width)
	})

	it('fills the row with each control, and lets a width class win', () => {
		const { container } = renderUI(
			<FormFilters aria-label="Filters">
				<FormFiltersBar>
					<FormFiltersRow>
						<Input name="search" aria-label="Search" />
						<Field className="w-48 shrink-0">
							<Input name="status" aria-label="Status" />
						</Field>
					</FormFiltersRow>
				</FormFiltersBar>
			</FormFilters>,
		)

		const [search, status] = [...getSlot(container, 'form-filters-row').children].map((child) =>
			child.getBoundingClientRect(),
		)

		const row = getSlot(container, 'form-filters-row').getBoundingClientRect()

		expect(status?.width).toBeNear(192, PIXEL)

		// The bare control takes the rest of the row, without the 192px and the gap.
		expect(search?.left).toBeNear(row.left, PIXEL)

		expect(status?.right).toBeNear(row.right, PIXEL)

		expect(search?.width).toBeGreaterThan(400)
	})

	it('fits the placeholders of a skeleton with no layout in the row', () => {
		const { container } = renderUI(
			<div className="w-80">
				<FormFiltersSkeleton />
			</div>,
		)

		const placeholders = [...container.querySelectorAll('[data-slot="placeholder"]')]

		expect(placeholders).toHaveLength(3)

		for (const placeholder of placeholders) {
			expect(placeholder.getBoundingClientRect().width).toBeLessThan(320 / 3)
		}
	})
})

/**
 * A `rail` bar is one row at every width. A Clear button with no label must
 * line up with the controls of the row, not with the label and the control
 * together. The bar once centered its regions, which put Clear about half a
 * label height above the controls.
 */
describe('FormFilters rail alignment (real browser)', () => {
	beforeAll(() => page.viewport(1024, 600))

	it('puts the middle of a label-less Clear on the middle of the controls', () => {
		const { container } = renderUI(
			// A Clear shows only while a field holds a value.
			<FormFilters aria-label="Filters" layout="rail" value={{ search: 'a' }}>
				<FormFiltersBar>
					<FormFiltersRow>
						<Field className="w-48">
							<Label>Search</Label>
							<Input name="search" placeholder="Search" />
						</Field>
						<Field className="w-48">
							<Label>Status</Label>
							<Input name="status" placeholder="Status" />
						</Field>
					</FormFiltersRow>
					<FormFiltersClear>Clear</FormFiltersClear>
				</FormFiltersBar>
			</FormFilters>,
		)

		const input = getSlot(container, 'control-frame')

		const clear = getSlot(container, 'form-filters-clear')

		const middle = (rect: DOMRect) => (rect.top + rect.bottom) / 2

		expect(middle(clear.getBoundingClientRect())).toBeNear(
			middle(input.getBoundingClientRect()),
			PIXEL,
		)
	})

	it('keeps the width of a Field, and of a Combobox beside it', () => {
		const { container } = renderUI(
			<div className="w-80">
				<FormFilters aria-label="Filters" layout="rail">
					<FormFiltersBar>
						<FormFiltersRow>
							<Combobox<string>
								name="region"
								aria-label="Region"
								className="w-52"
								displayValue={(value) => value}
							>
								<ComboboxOption value="north">North</ComboboxOption>
							</Combobox>
							<Field className="w-52">
								<Input name="status" aria-label="Status" />
							</Field>
						</FormFiltersRow>
					</FormFiltersBar>
				</FormFilters>
			</div>,
		)

		const widths = [...getSlot(container, 'form-filters-row').children].map(
			(child) => child.getBoundingClientRect().width,
		)

		expect(widths[0]).toBeNear(208, PIXEL)

		expect(widths[1]).toBeNear(208, PIXEL)
	})

	it('keeps the width of each placeholder of its skeleton', () => {
		const { container } = renderUI(
			<div className="w-80">
				<FormFiltersSkeleton layout="rail" fieldClassName="w-52" />
			</div>,
		)

		const placeholders = container.querySelectorAll('.w-52')

		expect(placeholders).toHaveLength(3)

		for (const placeholder of placeholders) {
			expect(placeholder.getBoundingClientRect().width).toBeNear(208, PIXEL)
		}

		// The bar clips the fields that do not fit, so its parent does not overflow.
		const parent = container.querySelector('.w-80')

		expect(parent?.scrollWidth).toBe(parent?.clientWidth)
	})
})
