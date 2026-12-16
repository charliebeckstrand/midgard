import { describe, expect, it } from 'vitest'
import { Input } from '../../../components/input'
import { TagInput } from '../../../components/tag-input'
import { GlassProvider } from '../../../providers/glass'
import { getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL, LAYOUT_UNIT } from '../../helpers/geometry/tolerance'

const tags = ['Design systems', 'Accessibility', 'Forms', 'Motion', 'Typography']

function middle(element: Element): number {
	const box = element.getBoundingClientRect()

	return box.top + box.height / 2
}

/**
 * The tags of a TagInput stay on one row and scroll, and `wrap` lets them wrap.
 *
 * Rides the real browser because the claim is a computed one: jsdom lays out no box.
 */
describe('the tag row of a TagInput (real browser)', () => {
	it('stays on one row and scrolls by default', () => {
		const { container } = renderUI(
			<div style={{ width: 300 }}>
				<TagInput aria-label="Topics" defaultValue={tags} />
			</div>,
		)

		const list = getSlot(container, 'tags')

		const [first, ...rest] = screen.getAllByRole('listitem') as [HTMLElement, ...HTMLElement[]]

		for (const chip of rest) expect(middle(chip)).toBeNear(middle(first), HALF_PIXEL)

		expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)

		const input = screen.getByRole('textbox')

		expect(middle(input)).toBeNear(middle(first), HALF_PIXEL)

		// The tags give way, and the input keeps room for a draft.
		const frame = list.closest('[data-slot=prefix]')?.parentElement as HTMLElement

		expect(input.getBoundingClientRect().width).toBeGreaterThanOrEqual(
			Math.min(frame.clientWidth / 2, 160) - HALF_PIXEL,
		)

		// The tags give way, and the add button keeps its full box.
		const suffix = getSlot(container, 'suffix')

		expect(suffix.scrollWidth).toBeLessThanOrEqual(suffix.clientWidth)
	})

	it('wraps with `wrap`, and keeps the add button on the first row at the end', () => {
		const { container } = renderUI(
			<div style={{ width: 300 }}>
				<TagInput aria-label="Topics" defaultValue={tags} wrap />
			</div>,
		)

		const chips = screen.getAllByRole('listitem')

		const first = chips[0] as HTMLElement

		const last = chips.at(-1) as HTMLElement

		expect(middle(last)).toBeGreaterThan(middle(first))

		const add = screen.getByRole('button', { name: 'Add tag' })

		expect(middle(add)).toBeNear(middle(first), HALF_PIXEL)

		const frame = getSlot(container, 'tags').closest('[data-slot=prefix]')?.parentElement

		const end = frame?.getBoundingClientRect().right ?? 0

		for (const chip of chips) {
			expect(chip.getBoundingClientRect().right).toBeLessThanOrEqual(
				add.getBoundingClientRect().left,
			)
		}

		expect(add.getBoundingClientRect().right).toBeLessThanOrEqual(end)

		const input = screen.getByRole('textbox')

		expect(input.getBoundingClientRect().top).toBeGreaterThanOrEqual(
			last.getBoundingClientRect().bottom,
		)

		// The input takes the full row below the tags, under the add button too.
		expect(input.getBoundingClientRect().right).toBeGreaterThan(add.getBoundingClientRect().right)
	})

	// The row of tags is an inner slot, two steps below the field, and an `sm` or
	// `xs` field takes a chip below `xs`. So a chip leaves at least 3px in the
	// frame, and the field keeps the height of an Input at each step.
	it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)(
		'keeps the height of an Input at %s, with room around each chip',
		(size) => {
			const { container } = renderUI(
				<div style={{ width: 400 }}>
					<Input aria-label="Name" size={size} />
					<TagInput aria-label="Topics" size={size} defaultValue={['Design', 'Forms']} />
				</div>,
			)

			const [input, field] = container.querySelectorAll<HTMLElement>(
				'[data-slot="control-frame"]',
			) as unknown as [HTMLElement, HTMLElement]

			const frame = field.getBoundingClientRect()

			expect(frame.height).toBeNear(input.getBoundingClientRect().height, LAYOUT_UNIT)

			for (const chip of screen.getAllByRole('listitem')) {
				const box = chip.getBoundingClientRect()

				expect(box.top - frame.top).toBeGreaterThanOrEqual(3 - HALF_PIXEL)

				expect(frame.bottom - box.bottom).toBeGreaterThanOrEqual(3 - HALF_PIXEL)
			}
		},
	)

	// A framed, wrapped field has a top padding, so its first row sits where one
	// row of tags sits when it does not wrap. A `bare` field takes no inset from
	// the edge of its frame, so its first wrapped row starts at the top edge.
	it.each(
		(['xs', 'sm', 'md', 'lg', 'xl'] as const).flatMap((size) =>
			(['default', 'outline', 'soft', 'glass', 'bare'] as const).map(
				(variant) => [size, variant] as const,
			),
		),
	)('places the first wrapped row at %s, %s', (size, variant) => {
		// A field inside a glass panel takes the `glass` surface.
		const surface = variant === 'glass' ? undefined : variant

		const fields = (
			<div style={{ width: 300 }}>
				<TagInput aria-label="One" size={size} variant={surface} defaultValue={['Design']} />
				<TagInput aria-label="Wrapped" size={size} variant={surface} defaultValue={tags} wrap />
			</div>
		)

		const { container } = renderUI(
			variant === 'glass' ? <GlassProvider>{fields}</GlassProvider> : fields,
		)

		const [one, wrapped] = [
			...container.querySelectorAll<HTMLElement>('[data-slot="control-frame"]'),
		].map(
			(frame) =>
				getSlot(frame, 'badge').getBoundingClientRect().top - frame.getBoundingClientRect().top,
		) as [number, number]

		expect(wrapped).toBeNear(variant === 'bare' ? 0 : one, HALF_PIXEL)
	})

	it.each(['xs', 'sm', 'lg'] as const)('aligns the add button with the first row at %s', (size) => {
		renderUI(
			<div style={{ width: 300 }}>
				<TagInput aria-label="Topics" size={size} defaultValue={tags} wrap />
			</div>,
		)

		const first = screen.getAllByRole('listitem')[0] as HTMLElement

		const add = screen.getByRole('button', { name: 'Add tag' })

		expect(middle(add)).toBeNear(middle(first), HALF_PIXEL)
	})
})
