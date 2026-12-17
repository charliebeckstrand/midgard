import { AnimatePresence } from 'motion/react'
import { describe, expect, it } from 'vitest'
import { MotionRoot } from '../../../primitives/motion'
import * as m from '../../../primitives/motion/motion-elements'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * An HTML `m` element is `inert` while it exits under `AnimatePresence`, and
 * each `m` element in the exiting subtree is too. The `inert` prop of the
 * caller stays. The exiting element also drops `data-open` (CONVENTIONS.md
 * §3.11).
 *
 * Real Motion is necessary: the instant mock removes the child in the commit
 * that closes it, so no exit occurs.
 */
const fade = {
	initial: { opacity: 0 },
	animate: { opacity: 1 },
	exit: { opacity: 0 },
	transition: { duration: 0.2 },
}

function Panel({ open, inert = false }: { open: boolean; inert?: boolean }) {
	return (
		<MotionRoot>
			<AnimatePresence initial={false}>
				{open && (
					<m.div data-testid="panel" data-open="" inert={inert} {...fade}>
						<m.span data-testid="inner" />
					</m.div>
				)}
			</AnimatePresence>
			<m.div data-testid="outside" />
		</MotionRoot>
	)
}

/** The HTML tags that the `m` wrappers give, each in a parent that takes it. */
const TAGS = [
	['div', m.div, 'div'],
	['li', m.li, 'ul'],
	['span', m.span, 'div'],
] as const

/** An element of `Element` under `AnimatePresence`, in a `Parent`. */
function TagPanel({
	Element,
	Parent,
	open,
	inert = false,
}: {
	Element: (typeof TAGS)[number][1]
	Parent: (typeof TAGS)[number][2]
	open: boolean
	inert?: boolean
}) {
	return (
		<MotionRoot>
			<Parent>
				<AnimatePresence initial={false}>
					{open && (
						<Element data-testid="panel" data-open="" inert={inert} {...fade}>
							<m.span data-testid="inner" />
						</Element>
					)}
				</AnimatePresence>
			</Parent>
		</MotionRoot>
	)
}

describe.each(TAGS)('m.%s exit (real Motion)', (_, Element, Parent) => {
	it('is live while present, and inert with its subtree while it exits', () => {
		const { rerender } = renderUI(<TagPanel Element={Element} Parent={Parent} open />)

		const panel = screen.getByTestId('panel')

		expect(panel).not.toHaveAttribute('inert')

		expect(panel).toHaveAttribute('data-open')

		rerender(<TagPanel Element={Element} Parent={Parent} open={false} />)

		expect(panel).toHaveAttribute('inert')

		expect(panel).not.toHaveAttribute('data-open')

		expect(screen.getByTestId('inner')).toHaveAttribute('inert')
	})

	it('keeps the inert prop of the caller while it is present', () => {
		renderUI(<TagPanel Element={Element} Parent={Parent} open inert />)

		expect(screen.getByTestId('panel')).toHaveAttribute('inert')
	})
})

describe('m element exit (real Motion)', () => {
	it('is inert while it exits, with each m element under it', async () => {
		const { rerender } = renderUI(<Panel open />)

		const panel = screen.getByTestId('panel')

		const inner = screen.getByTestId('inner')

		expect(panel).not.toHaveAttribute('inert')

		rerender(<Panel open={false} />)

		expect(panel).toHaveAttribute('inert')

		expect(inner).toHaveAttribute('inert')

		expect(screen.getByTestId('outside')).not.toHaveAttribute('inert')

		await waitFor(() => expect(panel).not.toBeInTheDocument())
	})

	it('clears the mark when it opens again during the exit', () => {
		const { rerender } = renderUI(<Panel open />)

		const panel = screen.getByTestId('panel')

		rerender(<Panel open={false} />)

		expect(panel).toHaveAttribute('inert')

		rerender(<Panel open />)

		expect(screen.getByTestId('panel')).toBe(panel)

		expect(panel).not.toHaveAttribute('inert')
	})

	it('drops data-open while it exits, and stamps it again on a second open', () => {
		const { rerender } = renderUI(<Panel open />)

		const panel = screen.getByTestId('panel')

		expect(panel).toHaveAttribute('data-open')

		rerender(<Panel open={false} />)

		expect(panel).toBeInTheDocument()

		expect(panel).not.toHaveAttribute('data-open')

		rerender(<Panel open />)

		expect(panel).toHaveAttribute('data-open')
	})

	it('keeps the inert prop of the caller while it is present', () => {
		renderUI(<Panel open inert />)

		expect(screen.getByTestId('panel')).toHaveAttribute('inert')
	})
})
