import { act, renderHook, waitFor } from '@testing-library/react'
import { Activity } from 'react'
import type { Mock } from 'vitest'
import { describe, expect, vi } from 'vitest'
import type { CopyButtonProps } from '../../components/copy-button'
import { CopyButton, useCopyButtonState } from '../../components/copy-button'
import {
	bySlot,
	deferred,
	expectAnnouncement,
	fireEvent,
	liveRegion,
	present,
	renderUI,
	screen,
	stubClipboard,
} from '../helpers'
import { it } from '../helpers/fake-clock'

/**
 * Puts `writeText` on the clipboard, and renders a CopyButton for the text
 * "hello". By default, the write succeeds.
 */
function renderCopy(
	props: Partial<CopyButtonProps> = {},
	writeText: Mock<Clipboard['writeText']> = vi.fn().mockResolvedValue(undefined),
) {
	stubClipboard({ writeText })

	const view = renderUI(<CopyButton text="hello" {...props} />)

	const button = present<HTMLButtonElement>(view.container.querySelector('button'), 'button')

	return { ...view, button, writeText }
}

describe('CopyButton', () => {
	it.each([
		{ variant: undefined, drawn: 'bare' },
		{ variant: 'flush' as const, drawn: 'flush' },
	])('draws the $drawn button for the variant $variant', ({ variant, drawn }) => {
		const { button } = renderCopy({ variant })

		expect(button).toHaveAttribute('data-variant', drawn)
	})

	it('is an action, not a toggle: no aria-pressed at rest or after a copy', async () => {
		const { button } = renderCopy()

		expect(button).not.toHaveAttribute('aria-pressed')

		await act(async () => {
			fireEvent.click(button)
		})

		await waitFor(() => expect(button).toHaveAttribute('aria-label', 'Copied'))

		expect(button).not.toHaveAttribute('aria-pressed')
	})

	// The code-block kata reads this attribute: its light-mode override paints
	// only while the attribute is absent, and so yields to the green palette of
	// the copied state.
	it('writes data-copied only while the copied state holds', async ({ clock }) => {
		const { button } = renderCopy({ timeout: 2000 })

		expect(button).not.toHaveAttribute('data-copied')

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(button).toHaveAttribute('aria-label', 'Copied'))

		expect(button).toHaveAttribute('data-copied', '')

		await clock.advance(2000)

		expect(button).not.toHaveAttribute('data-copied')
	})

	// The library does not select this anchor, so CONVENTIONS.md §3.9 keeps it
	// open: a wrapper can re-anchor the CopyButton that it renders.
	it('lets a wrapper re-anchor it with its own data-slot', () => {
		const { container } = renderUI(<CopyButton text="hello" data-slot="hex-copy" />)

		expect(bySlot(container, 'hex-copy')?.tagName).toBe('BUTTON')

		expect(bySlot(container, 'copy-button')).toBeNull()
	})

	it('lets a caller override the idle label', () => {
		const { container } = renderUI(<CopyButton text="#6366F1" aria-label="Copy hex value" />)

		expect(container.querySelector('button')).toHaveAttribute('aria-label', 'Copy hex value')
	})

	it('shows and announces the failed state when clipboard.writeText rejects, then reverts', async ({
		clock,
	}) => {
		const { button } = renderCopy({ timeout: 2000 }, vi.fn().mockRejectedValue(new Error('denied')))

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(button).toHaveAttribute('aria-label', 'Copy failed'))

		expect(button).toHaveAttribute('data-failed', '')

		expect(button).not.toHaveAttribute('data-copied')

		await expectAnnouncement('Copy failed')

		await clock.advance(2000)

		expect(button).toHaveAttribute('aria-label', 'Copy to clipboard')

		expect(button).not.toHaveAttribute('data-failed')
	})

	it('takes a new copy in the failed state', async () => {
		const writeText = vi
			.fn<Clipboard['writeText']>()
			.mockRejectedValueOnce(new Error('denied'))
			.mockResolvedValueOnce(undefined)

		const { button } = renderCopy({}, writeText)

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(button).toHaveAttribute('aria-label', 'Copy failed'))

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(button).toHaveAttribute('aria-label', 'Copied'))

		expect(writeText).toHaveBeenCalledTimes(2)

		expect(button).not.toHaveAttribute('data-failed')
	})

	it('hands the rejection to onCopyError and leaves onCopiedChange alone', async () => {
		const denial = new Error('denied')

		const onCopyError = vi.fn()
		const onCopiedChange = vi.fn()

		const { button } = renderCopy(
			{ onCopyError, onCopiedChange },
			vi.fn().mockRejectedValue(denial),
		)

		fireEvent.click(button)

		await waitFor(() => expect(onCopyError).toHaveBeenCalledExactlyOnceWith(denial))

		// A refused write is not a copy, so the copied state does not change.
		expect(onCopiedChange).not.toHaveBeenCalled()
	})

	it('says nothing on onCopyError when the write succeeds', async () => {
		const onCopyError = vi.fn()

		const { button, writeText } = renderCopy({ onCopyError })

		fireEvent.click(button)

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('hello'))

		expect(onCopyError).not.toHaveBeenCalled()
	})

	it('does not fire onCopiedChange on mount', () => {
		const onCopiedChange = vi.fn()

		renderUI(<CopyButton text="hello" onCopiedChange={onCopiedChange} />)

		expect(onCopiedChange).not.toHaveBeenCalled()
	})

	it('does not fire onCopiedChange when only the callback identity changes', () => {
		const first = vi.fn()

		const second = vi.fn()

		const { rerender } = renderUI(<CopyButton text="hello" onCopiedChange={first} />)

		rerender(<CopyButton text="hello" onCopiedChange={second} />)

		expect(first).not.toHaveBeenCalled()

		expect(second).not.toHaveBeenCalled()
	})

	it('fires onCopiedChange with true after a successful copy and false after the timeout', async ({
		clock,
	}) => {
		const onCopiedChange = vi.fn()

		const { button } = renderCopy({ timeout: 2000, onCopiedChange })

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(onCopiedChange).toHaveBeenCalledExactlyOnceWith(true))

		await clock.advance(2000)

		expect(onCopiedChange).toHaveBeenLastCalledWith(false)

		expect(onCopiedChange).toHaveBeenCalledTimes(2)
	})

	// The platform timer holds a 32-bit signed delay. Without the clamp, each of
	// these values overflows, and the copied state reverts at once.
	it.for([Infinity, 2 ** 31, 2 ** 32])(
		'holds the copied state for 2^31-1 ms when timeout is %d',
		async (timeout, { clock }) => {
			const write = deferred()

			const { button } = renderCopy(
				{ timeout },
				vi.fn(() => write.promise),
			)

			fireEvent.click(button)

			await act(async () => {
				write.resolve()
			})

			await clock.advance(2 ** 31 - 2)

			expect(button).toHaveAttribute('aria-label', 'Copied')

			await clock.advance(1)

			expect(button).toHaveAttribute('aria-label', 'Copy to clipboard')
		},
	)

	it('stays focusable and focused through the copied window (WCAG 2.4.3)', async () => {
		const { button, writeText } = renderCopy()

		button.focus()

		await act(async () => {
			fireEvent.click(button)
		})

		await waitFor(() => expect(button).toHaveAttribute('aria-label', 'Copied'))

		// Disabling here would drop keyboard focus to <body> mid-interaction.
		expect(button).not.toBeDisabled()

		expect(document.activeElement).toBe(button)

		// Re-activating during the window is a no-op, not a second write.
		await act(async () => {
			fireEvent.click(button)
		})

		expect(writeText).toHaveBeenCalledTimes(1)
	})

	// The copied state turns true only after the write. Thus a second activation
	// during the write must also be a no-op, or each write announces and notifies.
	it('writes and notifies once for two activations during one write', async () => {
		const write = deferred()

		const onCopiedChange = vi.fn()

		const { button, writeText } = renderCopy(
			{ onCopiedChange },
			vi.fn(() => write.promise),
		)

		fireEvent.click(button)

		fireEvent.click(button)

		await act(async () => {
			write.resolve()
		})

		expect(button).toHaveAttribute('aria-label', 'Copied')

		expect(writeText).toHaveBeenCalledTimes(1)

		expect(onCopiedChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	// The transitions end at unmount. A write that resolves after the unmount
	// does not announce, and does not tell the consumer.
	it('drops the late announcement and onCopiedChange when it unmounts during the write', async () => {
		const write = deferred()

		const onCopiedChange = vi.fn()

		const { button, unmount } = renderCopy(
			{ onCopiedChange },
			vi.fn(() => write.promise),
		)

		fireEvent.click(button)

		unmount()

		await act(async () => {
			write.resolve()
		})

		expect(onCopiedChange).not.toHaveBeenCalled()

		// The announcer makes its region at the first announcement.
		expect(liveRegion()).toBeNull()
	})

	// A write that rejects after the unmount still reaches onCopyError, but it
	// announces nothing.
	it('drops the late failure announcement when it unmounts during the write', async () => {
		const write = deferred()

		const onCopyError = vi.fn()

		const { button, unmount } = renderCopy(
			{ onCopyError },
			vi.fn(() => write.promise),
		)

		fireEvent.click(button)

		unmount()

		await act(async () => {
			write.reject(new Error('denied'))
		})

		expect(onCopyError).toHaveBeenCalledOnce()

		expect(liveRegion()).toBeNull()
	})

	// The X glyph stays while the failed state fades out, so it does not turn
	// into the check of the copied state.
	it('keeps the X glyph as the failed state reverts', async ({ clock }) => {
		const { button } = renderCopy({ timeout: 2000 }, vi.fn().mockRejectedValue(new Error('denied')))

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(button).toHaveAttribute('data-failed'))

		await clock.advance(2000)

		expect(button).not.toHaveAttribute('data-failed')

		expect(button.querySelector('svg.lucide-x')).toBeInTheDocument()

		expect(button.querySelector('svg.lucide-check')).not.toBeInTheDocument()
	})

	// No callback runs during the unmount, so the true that the consumer saw
	// gets no false.
	it('runs no callback when it unmounts in the copied window', async ({ clock }) => {
		const onCopiedChange = vi.fn()

		const { button, unmount } = renderCopy({ timeout: 2000, onCopiedChange })

		await act(async () => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(onCopiedChange).toHaveBeenCalledWith(true))

		unmount()

		await clock.advance(2000)

		expect(onCopiedChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	it('invokes a consumer onClick before copying', async () => {
		const onClick = vi.fn()

		const { button, writeText } = renderCopy({ onClick })

		fireEvent.click(button)

		expect(onClick).toHaveBeenCalledTimes(1)

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('hello'))

		expect(onClick.mock.invocationCallOrder[0]).toBeLessThan(
			writeText.mock.invocationCallOrder[0] ?? 0,
		)
	})

	it('copies when a consumer onClick prevents the default, because the copy is the activation', async () => {
		const { button, writeText } = renderCopy({ onClick: (event) => event.preventDefault() })

		fireEvent.click(button)

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('hello'))
	})

	it('announces success to a live region on copy', async () => {
		const { button } = renderCopy()

		fireEvent.click(button)

		await expectAnnouncement('Copied')
	})

	// A tooltip of `true` shows the name, so a description would say it two times.
	it('shows the name as the tooltip of `true`, and follows the copied state', async ({ clock }) => {
		const { button } = renderCopy({ 'aria-label': 'Copy link', tooltip: true })

		await clock.user.tab()

		expect(button).toHaveFocus()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Copy link')

		expect(button).not.toHaveAttribute('aria-describedby')

		await clock.user.keyboard('{Enter}')

		await clock.advance(0)

		expect(button).toHaveAccessibleName('Copied')

		expect(screen.getByRole('tooltip')).toHaveTextContent('Copied')

		expect(button).not.toHaveAttribute('aria-describedby')
	})

	it('describes the button with tooltip content that says more than the name', async ({
		clock,
	}) => {
		const { button } = renderCopy({ tooltip: 'Copy the share link' })

		await clock.user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Copy the share link')

		expect(button).toHaveAccessibleDescription('Copy the share link')
	})

	it('renders no tooltip without the prop', async ({ clock }) => {
		renderCopy()

		await clock.user.tab()

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
	})
})

describe('useCopyButtonState', () => {
	// A control other than CopyButton calls `copy` on each click. The copied state
	// is one window: a second call in it does not write, announce, or tell the
	// consumer that the state turned true again.
	it('drops a copy in the copied window, and copies again after the revert', async ({ clock }) => {
		const writeText = vi.fn().mockResolvedValue(undefined)

		const onCopiedChange = vi.fn()

		stubClipboard({ writeText })

		const { result } = renderHook(() =>
			useCopyButtonState({ text: 'hello', timeout: 1000, onCopiedChange }),
		)

		await act(() => result.current.copy())

		expect(result.current.copied).toBe(true)

		await act(() => result.current.copy())

		expect(writeText).toHaveBeenCalledTimes(1)

		expect(onCopiedChange).toHaveBeenCalledExactlyOnceWith(true)

		await clock.advance(1000)

		expect(result.current.copied).toBe(false)

		await act(() => result.current.copy())

		expect(writeText).toHaveBeenCalledTimes(2)

		expect(onCopiedChange.mock.calls).toEqual([[true], [false], [true]])
	})

	// K4-C03: a hidden Activity cleans up the effects, which clears the revert
	// timer. The state goes back to rest, so the button copies again.
	describe('in a hidden Activity', () => {
		function Hidable({
			mode,
			onCopiedChange,
		}: {
			mode: 'visible' | 'hidden'
			onCopiedChange?: (copied: boolean) => void
		}) {
			return (
				<Activity mode={mode}>
					<CopyButton text="hello" timeout={2000} onCopiedChange={onCopiedChange} />
				</Activity>
			)
		}

		it('goes back to rest when it hides in the copied window', async ({ clock }) => {
			const writeText = vi.fn().mockResolvedValue(undefined)

			const onCopiedChange = vi.fn()

			stubClipboard({ writeText })

			const { container, rerender } = renderUI(
				<Hidable mode="visible" onCopiedChange={onCopiedChange} />,
			)

			const button = present<HTMLButtonElement>(container.querySelector('button'), 'button')

			await act(async () => {
				fireEvent.click(button)
			})

			expect(button).toHaveAttribute('data-copied')

			rerender(<Hidable mode="hidden" onCopiedChange={onCopiedChange} />)

			await clock.advance(2000)

			rerender(<Hidable mode="visible" onCopiedChange={onCopiedChange} />)

			expect(button).not.toHaveAttribute('data-copied')

			await act(async () => {
				fireEvent.click(button)
			})

			expect(writeText).toHaveBeenCalledTimes(2)

			expect(button).toHaveAttribute('data-copied')

			// No callback runs at the cleanup.
			expect(onCopiedChange.mock.calls).toEqual([[true], [true]])
		})

		it('copies again after a write that settles while it is hidden', async () => {
			const write = deferred()

			const writeText = vi.fn(() => write.promise)

			stubClipboard({ writeText })

			const { container, rerender } = renderUI(<Hidable mode="visible" />)

			const button = present<HTMLButtonElement>(container.querySelector('button'), 'button')

			fireEvent.click(button)

			rerender(<Hidable mode="hidden" />)

			await act(async () => {
				write.resolve()
			})

			rerender(<Hidable mode="visible" />)

			expect(button).not.toHaveAttribute('data-copied')

			writeText.mockResolvedValue(undefined)

			await act(async () => {
				fireEvent.click(button)
			})

			expect(writeText).toHaveBeenCalledTimes(2)

			expect(button).toHaveAttribute('data-copied')
		})

		it('shows no failed state after a write that rejects while it is hidden', async () => {
			const write = deferred()

			stubClipboard({ writeText: vi.fn(() => write.promise) })

			const { container, rerender } = renderUI(<Hidable mode="visible" />)

			const button = present<HTMLButtonElement>(container.querySelector('button'), 'button')

			fireEvent.click(button)

			rerender(<Hidable mode="hidden" />)

			await act(async () => {
				write.reject(new Error('denied'))
			})

			rerender(<Hidable mode="visible" />)

			expect(button).not.toHaveAttribute('data-failed')

			expect(liveRegion()?.textContent ?? '').not.toContain('Copy failed')
		})

		// No cleanup comes after a write that starts while the effects are down,
		// so the write itself must free the next copy.
		it('copies again after a write that starts and settles while it is hidden', async () => {
			const write = deferred()

			const writeText = vi.fn(() => write.promise)

			stubClipboard({ writeText })

			let copy: () => Promise<void> = async () => {}

			function Probe() {
				copy = useCopyButtonState({ text: 'hello' }).copy

				return null
			}

			const view = renderUI(
				<Activity mode="visible">
					<Probe />
				</Activity>,
			)

			view.rerender(
				<Activity mode="hidden">
					<Probe />
				</Activity>,
			)

			void copy()

			await act(async () => {
				write.resolve()
			})

			view.rerender(
				<Activity mode="visible">
					<Probe />
				</Activity>,
			)

			writeText.mockResolvedValue(undefined)

			await act(() => copy())

			expect(writeText).toHaveBeenCalledTimes(2)
		})
	})

	// The copy starts the revert window. A later `timeout` applies to the next copy.
	it('keeps the revert window when the timeout changes while the copied state holds', async ({
		clock,
	}) => {
		stubClipboard({ writeText: vi.fn().mockResolvedValue(undefined) })

		const { result, rerender } = renderHook(
			({ timeout }: { timeout: number }) => useCopyButtonState({ text: 'hello', timeout }),
			{ initialProps: { timeout: 1000 } },
		)

		await act(() => result.current.copy())

		await clock.advance(600)

		rerender({ timeout: 5000 })

		await clock.advance(400)

		expect(result.current.copied).toBe(false)

		await act(() => result.current.copy())

		await clock.advance(4999)

		expect(result.current.copied).toBe(true)

		await clock.advance(1)

		expect(result.current.copied).toBe(false)
	})
})
