import type { RefObject } from 'react'
import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ConfirmFunction } from '../../components/confirm'
import { useConfirm } from '../../components/confirm'
import { confirmModule } from '../../components/confirm/confirm-loader'
import { UIProvider } from '../../providers/ui'
import { act, attach, deferred, fireEvent, renderUI, screen, waitFor } from '../helpers'

/** Renders a probe under a `UIProvider`, and returns the function it got. */
function setup(provider: { portalContainer?: HTMLElement } = {}) {
	const held: { confirm: ConfirmFunction | null } = { confirm: null }

	function Probe() {
		held.confirm = useConfirm()

		return null
	}

	const result = renderUI(
		<UIProvider {...provider}>
			<Probe />
		</UIProvider>,
	)

	// The provider loads the dialog in idle time, or on the first question when
	// that comes first, so the question waits for the dialog. The answer is in an object, so the await does not take it.
	const ask = async (options: Parameters<ConfirmFunction>[0] = {}) => {
		let answer: Promise<boolean> = Promise.resolve(false)

		act(() => {
			answer = (held.confirm as ConfirmFunction)(options)
		})

		await screen.findByRole('alertdialog')

		return { answer }
	}

	return { ...result, held, ask }
}

describe('useConfirm', () => {
	it('throws outside a UIProvider', () => {
		function Probe() {
			useConfirm()

			return null
		}

		expect(() => renderUI(<Probe />)).toThrow('useConfirm must be used within a UIProvider')
	})

	it('closes the question when its signal aborts, and answers false', async () => {
		const { ask } = setup()

		const controller = new AbortController()

		const { answer } = await ask({ title: 'Delete?', signal: controller.signal })

		act(() => controller.abort())

		await expect(answer).resolves.toBe(false)

		await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
	})

	it('shows no question for a signal that is aborted', async () => {
		const { held } = setup()

		let answer: Promise<boolean> | undefined

		act(() => {
			answer = held.confirm?.({ title: 'Delete?', signal: AbortSignal.abort() })
		})

		await expect(answer).resolves.toBe(false)

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
	})

	it('keeps a new question when the signal of the old one aborts', async () => {
		const { ask } = setup()

		const controller = new AbortController()

		await ask({ title: 'First?', signal: controller.signal })

		await ask({ title: 'Second?' })

		act(() => controller.abort())

		expect(screen.getByText('Second?')).toBeInTheDocument()
	})

	it('rejects the question when the dialog does not load', async () => {
		// The setup loads the dialog before each file, so the case stands in for a
		// page that has not loaded it, and for a load that fails, as when the
		// network drops.
		vi.spyOn(confirmModule, 'read').mockReturnValue(null)

		vi.spyOn(confirmModule, 'load').mockRejectedValue(new Error('Network down'))

		const { held } = setup()

		let answer: Promise<boolean> = Promise.resolve(false)

		act(() => {
			answer = (held.confirm as ConfirmFunction)({ title: 'Delete the file?' })
		})

		await act(async () => {
			await expect(answer).rejects.toThrow('Network down')
		})
	})

	it('shows the question in the alertdialog of the provider', async () => {
		const { ask } = setup()

		await ask({
			title: 'Delete the file?',
			description: 'You cannot undo this.',
			confirm: { label: 'Delete', color: 'red' },
			cancel: { label: 'Keep' },
		})

		const dialog = screen.getByRole('alertdialog')

		expect(dialog).toHaveTextContent('Delete the file?')

		expect(dialog).toHaveTextContent('You cannot undo this.')

		expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Keep' })).toBeInTheDocument()
	})

	it('resolves true when the user confirms', async () => {
		const { ask } = setup()

		const { answer } = await ask({ confirm: { label: 'Delete' } })

		fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

		await expect(answer).resolves.toBe(true)
	})

	it('resolves false when the user cancels', async () => {
		const { ask } = setup()

		const { answer } = await ask()

		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		await expect(answer).resolves.toBe(false)
	})

	it('resolves false when the user dismisses the dialog with Escape', async () => {
		const { ask } = setup()

		const { answer } = await ask()

		fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })

		await expect(answer).resolves.toBe(false)
	})

	it('resolves an open question false when a new question replaces it', async () => {
		const { ask } = setup()

		const { answer: first } = await ask({ title: 'First?' })

		const { answer: second } = await ask({ title: 'Second?' })

		await expect(first).resolves.toBe(false)

		expect(screen.getByRole('alertdialog')).toHaveTextContent('Second?')

		fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

		await expect(second).resolves.toBe(true)
	})

	it('resolves an open question false when the provider unmounts', async () => {
		const { ask, unmount } = setup()

		const { answer } = await ask()

		unmount()

		await expect(answer).resolves.toBe(false)
	})

	it('keeps the function identity across renders and questions', async () => {
		const seen = new Set<ConfirmFunction>()

		function Probe({ label }: { label: string }) {
			seen.add(useConfirm())

			return <span>{label}</span>
		}

		const { rerender } = renderUI(
			<UIProvider>
				<Probe label="a" />
			</UIProvider>,
		)

		rerender(
			<UIProvider>
				<Probe label="b" />
			</UIProvider>,
		)

		const [confirm] = seen

		act(() => {
			void confirm?.({})
		})

		await screen.findByRole('alertdialog')

		expect(seen.size).toBe(1)
	})

	it('holds the dialog open, pending, while the action runs, then resolves true', async () => {
		const { ask } = setup()

		const work = deferred()

		const { answer } = await ask({ confirm: { label: 'Delete' }, action: () => work.promise })

		const button = screen.getByRole('button', { name: 'Delete' })

		fireEvent.click(button)

		await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'))

		expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

		// A dismissal waits for the work.
		fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })

		expect(screen.getByRole('alertdialog')).toBeInTheDocument()

		await act(async () => {
			work.resolve()

			await work.promise
		})

		await expect(answer).resolves.toBe(true)
	})

	it('rejects with the error of a failed action', async () => {
		const { ask } = setup()

		const failure = new Error('Network down')

		const { answer } = await ask({
			action: () => Promise.reject(failure),
		})

		const caught = answer.catch((error: unknown) => error)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

			await caught
		})

		await expect(caught).resolves.toBe(failure)
	})

	it('portals the dialog into the container of the provider', async () => {
		const target = attach(document.createElement('div'))

		const { ask } = setup({ portalContainer: target })

		await ask()

		expect(target).toContainElement(screen.getByRole('alertdialog'))
	})

	describe('focus at the close', () => {
		/** A list whose rows each delete themselves after a confirm. */
		function Rows({
			initial,
			after,
		}: {
			initial: string[]
			after?: RefObject<HTMLElement | null>
		}) {
			const confirm = useConfirm()

			const [rows, setRows] = useState(initial)

			return (
				<ul>
					{rows.map((row) => (
						<li key={row}>
							<span>{row}</span>
							<button
								type="button"
								// The action removes the row while the dialog is open, so the
								// control that asked is gone when the dialog closes.
								onClick={() =>
									confirm({
										confirm: { label: 'Delete' },
										returnFocusTo: after,
										action: () => setRows((list) => list.filter((item) => item !== row)),
									})
								}
							>
								Delete {row}
							</button>
						</li>
					))}
				</ul>
			)
		}

		/** Asks from the button of `row`, confirms, and waits for the dialog to leave. */
		async function deleteRow(row: string) {
			const button = screen.getByRole('button', { name: `Delete ${row}` })

			button.focus()

			fireEvent.click(button)

			await screen.findByRole('alertdialog')

			fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

			await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
		}

		it('moves the focus into the nearest ancestor when the asking control is gone', async () => {
			renderUI(
				<UIProvider>
					<Rows initial={['A', 'B']} />
				</UIProvider>,
			)

			await deleteRow('A')

			await waitFor(() => expect(screen.getByRole('button', { name: 'Delete B' })).toHaveFocus())
		})

		it('goes on up when the nearest ancestor holds no control', async () => {
			renderUI(
				<UIProvider>
					<div>
						<Rows initial={['A']} />
						<button type="button">Add row</button>
					</div>
				</UIProvider>,
			)

			await deleteRow('A')

			await waitFor(() => expect(screen.getByRole('button', { name: 'Add row' })).toHaveFocus())
		})

		it('gives the focus to returnFocusTo', async () => {
			function Page() {
				const after = useRef<HTMLButtonElement>(null)

				return (
					<>
						<Rows initial={['A', 'B']} after={after} />
						<button ref={after} type="button">
							Add row
						</button>
					</>
				)
			}

			renderUI(
				<UIProvider>
					<Page />
				</UIProvider>,
			)

			await deleteRow('A')

			await waitFor(() => expect(screen.getByRole('button', { name: 'Add row' })).toHaveFocus())
		})
	})
})
