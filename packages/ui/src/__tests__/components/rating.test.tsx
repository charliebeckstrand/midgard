import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { Description, Field, Label } from '../../components/fieldset'
import { Rating, RatingSkeleton } from '../../components/rating'
import { Form } from '../../modules/form'
import { ControlScope } from '../../primitives/control/context'
import { act, allBySlot, bySlot, fireEvent, renderUI, screen, setupUser } from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'
import { serverMarkup } from '../helpers/hydrate'

/** The stars' own radios, in draw order. */
function stars(container: HTMLElement): HTMLInputElement[] {
	return allBySlot(container, 'rating-input') as HTMLInputElement[]
}

/**
 * Checks that the row draws `count` fills, and that each fill recedes when
 * `receded` is true and holds full strength when it is false.
 *
 * @returns The fills, in draw order.
 */
const expectFills = vi.defineHelper(
	(container: HTMLElement, count: number, { receded }: { receded: boolean }) => {
		const fills = allBySlot(container, 'rating-fill')

		expect(fills).toHaveLength(count)

		for (const fill of fills) {
			if (receded) expect(fill).toHaveClass('text-current/40')
			else expect(fill).not.toHaveClass('text-current/40')
		}

		return fills
	},
)

describe('Rating', () => {
	it('puts the native props and the ref on the row, in both forms', () => {
		const ref = { current: null as HTMLSpanElement | null }

		const onKeyDown = vi.fn()

		const { container, rerender } = renderUI(
			<Rating aria-label="Score" ref={ref} data-testid="score" onKeyDown={onKeyDown} />,
		)

		const row = bySlot(container, 'rating')

		expect(ref.current).toBe(row)

		expect(row).toHaveAttribute('data-testid', 'score')

		fireEvent.keyDown(screen.getAllByRole('radio')[0] as HTMLElement, { key: 'ArrowRight' })

		expect(onKeyDown).toHaveBeenCalledOnce()

		rerender(<Rating aria-label="Score" readOnly value={3} ref={ref} data-testid="score" />)

		expect(bySlot(container, 'rating')).toHaveRole('img')

		expect(bySlot(container, 'rating')).toHaveAttribute('data-testid', 'score')
	})

	it('renders one radio per star in a named radiogroup', () => {
		const { container } = renderUI(<Rating aria-label="Score" />)

		const group = bySlot(container, 'rating')

		expect(group).toHaveRole('radiogroup')

		expect(group).toHaveAttribute('aria-label', 'Score')

		expect(stars(container)).toHaveLength(5)
	})

	it('takes the star count from `count`', () => {
		const { container } = renderUI(<Rating aria-label="Score" count={3} />)

		expect(stars(container)).toHaveLength(3)
	})

	it('counts the scores on from the first set of five stars', () => {
		const { container } = renderUI(<Rating aria-label="Score" count={7} />)

		expect(stars(container).map((star) => star.value)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
	})

	it('groups its radios under an id of its own, not the bound field name', () => {
		const { container } = renderUI(
			<Form defaultValues={{ score: 0 }}>
				<Rating aria-label="Score" name="score" />
			</Form>,
		)

		// Two ratings bound to different fields must not merge into one native
		// group, so the grouping name is never the field name.
		expect(stars(container)[0]?.name).not.toBe('score')
	})

	it('checks the radio standing for the current value', () => {
		const { container } = renderUI(<Rating aria-label="Score" defaultValue={3} />)

		expect(stars(container).map((star) => star.checked)).toEqual([false, false, true, false, false])
	})

	it('names each star through getValueText', () => {
		const { container } = renderUI(
			<Rating aria-label="Score" count={3} getValueText={(v, c) => `${v}/${c}`} />,
		)

		expect(stars(container).map((star) => star.getAttribute('aria-label'))).toEqual([
			'1/3',
			'2/3',
			'3/3',
		])
	})

	it('commits the picked star', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(<Rating aria-label="Score" onValueChange={onValueChange} />)

		await user.click(stars(container)[3] as HTMLInputElement)

		expect(onValueChange).toHaveBeenCalledWith(4)
	})

	it('clears when the current score is clicked again', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" defaultValue={4} onValueChange={onValueChange} />,
		)

		await user.click(stars(container)[3] as HTMLInputElement)

		// The canceled activation restores the radio, so no `change` set the same
		// star straight back.
		expect(onValueChange).toHaveBeenCalledExactlyOnceWith(null)
	})

	it('recedes the fill while the pointer rests on the star that would clear it', async () => {
		const user = setupUser()

		const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} />)

		const fill = () => allBySlot(container, 'rating-fill')[0]

		expect(fill()).not.toHaveClass('text-current/40')

		// At a score of one this is the only filled star, so without the recede
		// nothing on the row answers the pointer.
		await user.hover(allBySlot(container, 'rating-star')[0] as HTMLElement)

		expect(fill()).toHaveClass('text-current/40')
	})

	it('previews rather than recedes on a star that would set a score', async () => {
		const user = setupUser()

		const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} />)

		await user.hover(allBySlot(container, 'rating-star')[2] as HTMLElement)

		expectFills(container, 3, { receded: false })
	})

	// A tap sends the compatibility mouse events with no leave after them, so a
	// preview from them stays on the new score and draws it as cleared.
	it('does not recede the score that a tap sets', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(<Rating aria-label="Score" onValueChange={onValueChange} />)

		await user.pointer({ keys: '[TouchA]', target: stars(container)[2] as HTMLInputElement })

		expect(onValueChange).toHaveBeenLastCalledWith(3)

		expectFills(container, 3, { receded: false })
	})

	// A commit that no press starts is a key: an arrow key or Space. The value
	// then moves away from the star under the pointer, so the preview of that
	// star must go (B01-R6).
	describe('a commit with no press', () => {
		/** The label of `score`, which takes the pointer. */
		function label(container: HTMLElement, score: number): HTMLElement {
			const node = container.querySelector<HTMLElement>(`label[data-value="${score}"]`)

			if (!node) throw new Error(`no label for ${score}`)

			return node
		}

		it('draws the committed score, not the hovered one', () => {
			const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} />)

			fireEvent.pointerEnter(label(container, 2), { pointerType: 'mouse' })

			fireEvent.click(stars(container)[2] as HTMLInputElement)

			for (const fill of expectFills(container, 3, { receded: false })) {
				expect(fill).toHaveStyle({ width: '100%' })
			}
		})

		it('draws no stars after a clear', () => {
			const { container } = renderUI(<Rating aria-label="Score" defaultValue={2} />)

			fireEvent.pointerEnter(label(container, 2), { pointerType: 'mouse' })

			// Space on the checked radio: the click clears the score.
			fireEvent.click(stars(container)[1] as HTMLInputElement)

			expect(allBySlot(container, 'rating-fill')).toHaveLength(0)
		})

		it('keeps the preview of a press, so the new score recedes under the pointer', () => {
			const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} />)

			fireEvent.pointerEnter(label(container, 3), { pointerType: 'mouse' })

			fireEvent.pointerDown(label(container, 3), { pointerType: 'mouse' })

			fireEvent.click(stars(container)[2] as HTMLInputElement)

			expectFills(container, 3, { receded: true })
		})

		// A press that ends with no click commits nothing, so it must not mark the
		// next commit as a press.
		it('forgets a canceled press', () => {
			const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} />)

			fireEvent.pointerEnter(label(container, 2), { pointerType: 'mouse' })

			fireEvent.pointerDown(label(container, 2), { pointerType: 'mouse' })

			fireEvent.pointerCancel(label(container, 2), { pointerType: 'mouse' })

			fireEvent.click(stars(container)[2] as HTMLInputElement)

			expectFills(container, 3, { receded: false })
		})

		it('forgets a press that ended off the row once a key goes down', () => {
			const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} />)

			fireEvent.pointerEnter(label(container, 2), { pointerType: 'mouse' })

			// The press is dragged off the row and released there, so no click follows.
			fireEvent.pointerDown(label(container, 2), { pointerType: 'mouse' })

			fireEvent.keyDown(stars(container)[0] as HTMLInputElement, { key: 'ArrowRight' })

			fireEvent.click(stars(container)[2] as HTMLInputElement)

			expectFills(container, 3, { receded: false })
		})
	})

	it('does not recede when there is nothing to clear', async () => {
		const user = setupUser()

		const { container } = renderUI(<Rating aria-label="Score" defaultValue={1} clearable={false} />)

		await user.hover(allBySlot(container, 'rating-star')[0] as HTMLElement)

		expect(allBySlot(container, 'rating-fill')[0]).not.toHaveClass('text-current/40')
	})

	it('keeps the score when clearable is off', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Rating
				aria-label="Score"
				defaultValue={4}
				clearable={false}
				onValueChange={onValueChange}
			/>,
		)

		await user.click(stars(container)[3] as HTMLInputElement)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('binds to a Form field by name', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Form defaultValues={{ score: 2 }}>
				<Rating aria-label="Score" name="score" />
				<FieldProbe name="score" />
			</Form>,
		)

		expect(stars(container)[1]?.checked).toBe(true)

		await user.click(stars(container)[4] as HTMLInputElement)

		expect(getFieldProbe('score')).toHaveTextContent('5')
	})

	it('names the group from an enclosing Field label', () => {
		const { container } = renderUI(
			<Field>
				<Label as="span">How was it?</Label>
				<Rating defaultValue={3} />
			</Field>,
		)

		const group = bySlot(container, 'rating')

		const labelId = bySlot(container, 'label')?.getAttribute('id')

		expect(group).toHaveAttribute('aria-labelledby', labelId)

		// The two naming attributes are never both set.
		expect(group).not.toHaveAttribute('aria-label')
	})

	it('merges aria-labelledby after the Field label', () => {
		renderUI(
			<>
				<span id="rating-hint">Out of five</span>
				<Field>
					<Label as="span">Quality</Label>
					<Rating aria-labelledby="rating-hint" defaultValue={3} />
				</Field>
			</>,
		)

		expect(screen.getByRole('radiogroup')).toHaveAccessibleName('Quality Out of five')
	})

	it('keeps the Field label over aria-label', () => {
		renderUI(
			<Field>
				<Label as="span">Quality</Label>
				<Rating aria-label="Score" defaultValue={3} />
			</Field>,
		)

		const group = screen.getByRole('radiogroup')

		expect(group).toHaveAccessibleName('Quality')

		expect(group).not.toHaveAttribute('aria-label')
	})

	it('puts the resolved id on the row', () => {
		const { container } = renderUI(<Rating id="score" aria-label="Score" />)

		expect(bySlot(container, 'rating')).toHaveAttribute('id', 'score')
	})

	it('puts the id of an enclosing Field on the row', () => {
		const { container } = renderUI(
			<Field htmlFor="score">
				<Label as="span">How was it?</Label>
				<Rating />
			</Field>,
		)

		expect(container.querySelector('#score')).toBe(bySlot(container, 'rating'))
	})

	describe('required', () => {
		it('sets aria-required on the radiogroup from an enclosing Control or its own prop', () => {
			const { rerender } = renderUI(
				<Control required>
					<Rating aria-label="Score" />
				</Control>,
			)

			expect(screen.getByRole('radiogroup', { name: 'Score' })).toHaveAttribute(
				'aria-required',
				'true',
			)

			rerender(<Rating aria-label="Score" required />)

			expect(screen.getByRole('radiogroup', { name: 'Score' })).toHaveAttribute(
				'aria-required',
				'true',
			)

			rerender(<Rating aria-label="Score" />)

			expect(screen.getByRole('radiogroup', { name: 'Score' })).not.toHaveAttribute('aria-required')
		})
	})

	// WCAG 2.5.8: each star of the interactive form has a hit area of the floor of
	// `TouchTarget`, in a cell of at least that floor.
	describe('target size', () => {
		it('puts each star label in a hit area, in a cell of the floor', () => {
			const { container } = renderUI(<Rating aria-label="Score" count={3} />)

			for (const star of allBySlot(container, 'rating-star')) {
				expect(star.querySelector('[data-slot="touch-target"]')).not.toBeNull()

				expect(star).toHaveClass('min-w-6', 'pointer-coarse:min-w-11')
			}
		})

		it('gives each half of a star a 24px label from the center, in a cell of two halves', () => {
			const { container } = renderUI(<Rating aria-label="Score" step={0.5} count={1} />)

			const [start, end] = allBySlot(container, 'rating-half')

			expect(start).toHaveClass('w-6', 'end-1/2')

			expect(end).toHaveClass('w-6', 'start-1/2')

			for (const half of [start, end])
				expect(half?.querySelector('[data-slot="touch-target"]')).not.toBeNull()

			expect(bySlot(container, 'rating-star')).toHaveClass('min-w-12')
		})

		it('keeps the stars of the display form at the size of the glyph', () => {
			const { container } = renderUI(<Rating aria-label="Score" readOnly value={2.5} />)

			for (const star of allBySlot(container, 'rating-star'))
				expect(star).not.toHaveClass('min-w-6')
		})
	})

	describe('half step', () => {
		it('renders two radios per star, the half score first', () => {
			const { container } = renderUI(<Rating aria-label="Score" step={0.5} count={2} />)

			expect(stars(container).map((star) => star.value)).toEqual(['0.5', '1', '1.5', '2'])

			expect(allBySlot(container, 'rating-star')).toHaveLength(2)
		})

		it('names each half through getValueText', () => {
			const { container } = renderUI(<Rating aria-label="Score" step={0.5} count={1} />)

			expect(stars(container).map((star) => star.getAttribute('aria-label'))).toEqual([
				'0.5 out of 1 star',
				'1 out of 1 star',
			])
		})

		it('commits a half score and draws half of that star', async () => {
			const user = setupUser()

			const onValueChange = vi.fn()

			const { container } = renderUI(
				<Rating aria-label="Score" step={0.5} onValueChange={onValueChange} />,
			)

			await user.click(stars(container)[6] as HTMLInputElement)

			expect(onValueChange).toHaveBeenCalledWith(3.5)

			const fills = allBySlot(container, 'rating-fill')

			expect(fills).toHaveLength(4)

			expect(fills[3]).toHaveStyle({ width: '50%' })
		})

		it('previews the half under the pointer', async () => {
			const user = setupUser()

			const { container } = renderUI(<Rating aria-label="Score" step={0.5} />)

			await user.hover(allBySlot(container, 'rating-half')[4] as HTMLElement)

			const fills = allBySlot(container, 'rating-fill')

			expect(fills).toHaveLength(3)

			expect(fills[2]).toHaveStyle({ width: '50%' })
		})

		it('clears when the current half score is clicked again', async () => {
			const user = setupUser()

			const onValueChange = vi.fn()

			const { container } = renderUI(
				<Rating aria-label="Score" step={0.5} defaultValue={2.5} onValueChange={onValueChange} />,
			)

			expect(stars(container)[4]?.checked).toBe(true)

			await user.click(stars(container)[4] as HTMLInputElement)

			expect(onValueChange).toHaveBeenCalledExactlyOnceWith(null)
		})
	})

	describe('read-only', () => {
		it('renders one labeled image and takes no input', () => {
			const { container } = renderUI(<Rating readOnly value={4} />)

			const group = bySlot(container, 'rating')

			expect(group).toHaveRole('img')

			expect(group).toHaveAttribute('aria-label', '4 out of 5 stars')

			expect(stars(container)).toHaveLength(0)
		})

		it('joins the score to a consumer aria-label', () => {
			renderUI(<Rating readOnly aria-label="Quality" value={4} />)

			expect(screen.getByRole('img')).toHaveAccessibleName('Quality 4 out of 5 stars')
		})

		it('joins the score to a consumer aria-labelledby', () => {
			renderUI(
				<>
					<span id="rating-name">Service</span>
					<Rating readOnly aria-labelledby="rating-name" value={2} />
				</>,
			)

			expect(screen.getByRole('img')).toHaveAccessibleName('Service 2 out of 5 stars')
		})

		it('joins the score to the Field label and a consumer aria-labelledby', () => {
			renderUI(
				<>
					<span id="rating-name">Service</span>
					<Field>
						<Label as="span">Visit</Label>
						<Rating readOnly aria-labelledby="rating-name" value={2} />
					</Field>
				</>,
			)

			expect(screen.getByRole('img')).toHaveAccessibleName('Visit Service 2 out of 5 stars')
		})

		it('joins the score to an enclosing Field label', () => {
			renderUI(
				<Field>
					<Label as="span">How was it?</Label>
					<Rating readOnly value={3} />
				</Field>,
			)

			expect(screen.getByRole('img')).toHaveAccessibleName('How was it? 3 out of 5 stars')
		})

		it('keeps a consumer aria-describedby', () => {
			renderUI(
				<>
					<span id="rating-note">Average of 12 reviews</span>
					<Rating readOnly aria-label="Quality" aria-describedby="rating-note" value={4} />
				</>,
			)

			expect(screen.getByRole('img')).toHaveAccessibleDescription('Average of 12 reviews')
		})

		it('takes the description of an enclosing Field', () => {
			renderUI(
				<Field>
					<Label as="span">How was it?</Label>
					<Rating readOnly value={3} />
					<Description>From your last visit</Description>
				</Field>,
			)

			expect(screen.getByRole('img')).toHaveAccessibleDescription('From your last visit')
		})

		it('keeps its name through the resolved id', () => {
			renderUI(<Rating readOnly id="score" aria-label="Quality" value={4} />)

			const image = screen.getByRole('img')

			expect(image).toHaveAttribute('id', 'score')

			expect(image).toHaveAccessibleName('Quality 4 out of 5 stars')
		})

		it('puts the id of an enclosing Field on the row', () => {
			const { container } = renderUI(
				<Field htmlFor="score">
					<Label as="span">How was it?</Label>
					<Rating readOnly value={3} />
				</Field>,
			)

			expect(container.querySelector('#score')).toBe(bySlot(container, 'rating'))
		})

		it('draws a fractional score as a part star', () => {
			const { container } = renderUI(<Rating readOnly value={3.5} />)

			expect(allBySlot(container, 'rating-star')).toHaveLength(5)

			const fills = allBySlot(container, 'rating-fill')

			expect(fills).toHaveLength(1)

			expect(fills[0]?.style.width).toBe('50%')

			const whole = allBySlot(container, 'rating-star').filter(
				(star) => star.getAttribute('fill') === 'currentColor',
			)

			expect(whole).toHaveLength(3)
		})

		it('draws a whole or an empty star as one glyph', () => {
			const { container } = renderUI(<Rating readOnly value={2} />)

			const tags = allBySlot(container, 'rating-star').map((star) => star.tagName.toLowerCase())

			expect(tags).toEqual(['svg', 'svg', 'svg', 'svg', 'svg'])

			expect(allBySlot(container, 'rating-fill')).toHaveLength(0)
		})
	})

	// K3-C02: a swap to the display form under the lock would unmount the
	// focused radio, and focus would fall to the body.
	describe('in a locked scope', () => {
		function Locked({ locked, readOnly }: { locked: boolean; readOnly?: boolean }) {
			return (
				<ControlScope locked={locked}>
					<Rating aria-label="Score" readOnly={readOnly} defaultValue={3} />
				</ControlScope>
			)
		}

		it('keeps its radios and the focus, read-only, and takes no input', () => {
			const onValueChange = vi.fn()

			const { container, rerender } = renderUI(
				<ControlScope locked={false}>
					<Rating aria-label="Score" defaultValue={3} onValueChange={onValueChange} />
				</ControlScope>,
			)

			const radio = stars(container)[2]

			act(() => radio?.focus())

			rerender(
				<ControlScope locked={true}>
					<Rating aria-label="Score" defaultValue={3} onValueChange={onValueChange} />
				</ControlScope>,
			)

			expect(document.activeElement).toBe(radio)

			expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-readonly', 'true')

			fireEvent.click(stars(container)[4] as HTMLInputElement)

			fireEvent.click(stars(container)[2] as HTMLInputElement)

			expect(onValueChange).not.toHaveBeenCalled()

			expect(stars(container).map((star) => star.checked)).toEqual([
				false,
				false,
				true,
				false,
				false,
			])

			rerender(
				<ControlScope locked={false}>
					<Rating aria-label="Score" defaultValue={3} onValueChange={onValueChange} />
				</ControlScope>,
			)

			expect(document.activeElement).toBe(radio)

			expect(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-readonly')
		})

		it('keeps the display form of a read-only row', () => {
			const { rerender } = renderUI(<Locked locked={false} readOnly />)

			rerender(<Locked locked readOnly />)

			expect(screen.getByRole('img')).toHaveAccessibleName('Score 3 out of 5 stars')
		})

		it('shows the display form when it mounts in the lock', () => {
			const { container, rerender } = renderUI(<Locked locked />)

			expect(stars(container)).toHaveLength(0)

			rerender(<Locked locked={false} />)

			expect(stars(container)).toHaveLength(5)
		})
	})

	it('takes no input while disabled', () => {
		const { container } = renderUI(<Rating aria-label="Score" disabled defaultValue={3} />)

		expect(bySlot(container, 'rating')).toHaveAttribute('data-disabled')

		expect(stars(container)).toHaveLength(0)

		expect(screen.getByRole('img')).toHaveAccessibleName('Score 3 out of 5 stars')
	})

	it('takes the description of an enclosing Field while disabled', () => {
		renderUI(
			<Field>
				<Label as="span">How was it?</Label>
				<Rating disabled defaultValue={3} />
				<Description>Rating closes after a week</Description>
			</Field>,
		)

		expect(screen.getByRole('img')).toHaveAccessibleDescription('Rating closes after a week')
	})
})

describe('RatingSkeleton', () => {
	// The class strings came from the render before the skeleton moved from the
	// extras into the config. A change in them is a change in the silhouette.
	// The stepped glyph `density-size-*` wins over the Placeholder's default height.
	const placeholder = [
		'bg-zinc-200 dark:bg-zinc-700 forced-colors:outline-solid forced-colors:outline-1 block density-any:h-4',
		'skeleton-aurora:skeleton-aurora motion-safe:animate-pulse',
		'skeleton-aurora:motion-safe:animate-skeleton-aurora rounded-sm',
	].join(' ')

	// The glyph and the gap are stepped classes, so the browser picks the step of the nearest
	// scope. The real row and its stars share them.
	const row =
		'inline-flex items-center w-fit disabled:opacity-50 data-disabled:opacity-50 group-disabled:opacity-50 density-gap-[0.25,0.5,0.75,1,1.25]'

	const hue = 'text-amber-600 dark:text-amber-600'

	const glyph = 'density-size-[4,4.5,5,5.5,6]'

	it.each(['sm', 'md', 'lg', undefined] as const)(
		'keeps the silhouette classes at size %s',
		(size) => {
			const { container } = renderUI(<RatingSkeleton size={size} count={2} />)

			const rowEl = container.firstElementChild as HTMLElement

			expect(rowEl.className).toBe(`${row} ${hue}`)

			expect(rowEl.dataset.density).toBe(size)

			const classes = allBySlot(container, 'placeholder').map((star) => star.className)

			expect(classes).toEqual([`${placeholder} ${glyph}`, `${placeholder} ${glyph}`])
		},
	)

	/*
	 * A rating can sit in a line of text, so its skeleton has to be able to as well. Parsed back
	 * from server markup, the way a browser meets it: a `div` inside a `<p>` makes the parser
	 * close the paragraph there, and the tree it hydrates no longer matches.
	 */
	it('stands in for a rating inside a paragraph, as server markup', () => {
		const container = serverMarkup(
			<p>
				Rated <RatingSkeleton count={2} />
			</p>,
		)

		const paragraph = container.querySelector('p')

		const row = paragraph?.lastElementChild

		expect(row?.tagName).toBe('SPAN')

		expect(allBySlot(container, 'placeholder').map((star) => star.tagName)).toEqual([
			'SPAN',
			'SPAN',
		])

		expect(container.children).toHaveLength(1)
	})
})

describe('Rating native form reset', () => {
	it('returns an uncontrolled rating to defaultValue', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<form>
				<Rating aria-label="Score" defaultValue={2} onValueChange={onValueChange} />
				<button type="reset">Reset</button>
			</form>,
		)

		fireEvent.click(stars(container)[3] as HTMLInputElement)

		expect(allBySlot(container, 'rating-fill')).toHaveLength(4)

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(stars(container).map((star) => star.checked)).toEqual([false, true, false, false, false])

		expect(allBySlot(container, 'rating-fill')).toHaveLength(2)

		expect(onValueChange).toHaveBeenLastCalledWith(2)
	})

	it.each([
		['readOnly', { readOnly: true }],
		['disabled', { disabled: true }],
	])('returns an uncontrolled rating to defaultValue while %s', async (_, dead) => {
		const onValueChange = vi.fn()

		const row = (props: { readOnly?: boolean; disabled?: boolean }) => (
			<form>
				<Rating aria-label="Score" defaultValue={2} onValueChange={onValueChange} {...props} />
				<button type="reset">Reset</button>
			</form>
		)

		const { container, rerender } = renderUI(row({}))

		fireEvent.click(stars(container)[3] as HTMLInputElement)

		rerender(row(dead))

		expect(screen.getByRole('img')).toHaveAccessibleName('Score 4 out of 5 stars')

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(screen.getByRole('img')).toHaveAccessibleName('Score 2 out of 5 stars')

		expect(onValueChange).toHaveBeenLastCalledWith(2)
	})

	it('adds no input to a controlled display row', () => {
		const { container } = renderUI(<Rating readOnly value={4} />)

		expect(container.querySelector('input')).toBeNull()
	})

	it('keeps the score when a Form cancels the native reset', async () => {
		const { container } = renderUI(
			<Form defaultValues={{}}>
				<Rating aria-label="Score" defaultValue={2} />
				<button type="reset">Reset</button>
			</Form>,
		)

		fireEvent.click(stars(container)[3] as HTMLInputElement)

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(allBySlot(container, 'rating-fill')).toHaveLength(4)
	})
})
