import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ChatCitation, ChatPromptItem, ChatPromptSource } from '../../modules/chat'
import { ChatPrompt } from '../../modules/chat'
import {
	deferred,
	expectAnnouncement,
	fireEvent,
	getSlot,
	noop,
	renderUI,
	screen,
	setupUser,
	waitFor,
} from '../helpers'
import { axe } from '../helpers/axe'

const ITEMS: ChatPromptItem[] = [
	{ key: 'late', label: 'Late stops', selector: { dataset: 'late' } },
	{ key: 'routes', label: 'Routes', selector: { dataset: 'routes' } },
	{ key: 'depots', label: 'Depots', selector: { dataset: 'depots' } },
]

const datasets: ChatPromptSource = {
	trigger: '@',
	target: 'dataset',
	label: 'Datasets',
	search: (query) => ITEMS.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
}

const commands: ChatPromptSource = {
	trigger: '/',
	target: 'command',
	label: 'Commands',
	at: 'start',
	search: () => [{ key: 'clear', label: 'clear', selector: 'clear' }],
}

/** A composer that holds its own draft, and reports each change of it. */
function Composer({
	sources,
	onDraft = noop,
	onSubmit = noop,
	onCancelEdit,
}: {
	sources: readonly ChatPromptSource[]
	onDraft?: (value: string, citations: readonly ChatCitation[]) => void
	onSubmit?: () => void
	onCancelEdit?: () => void
}) {
	const [draft, setDraft] = useState<{ value: string; citations: readonly ChatCitation[] }>({
		value: '',
		citations: [],
	})

	return (
		<ChatPrompt
			value={draft.value}
			citations={draft.citations}
			onValueChange={(value, citations) => {
				setDraft({ value, citations })

				onDraft(value, citations)
			}}
			sources={sources}
			onSubmit={onSubmit}
			onEscape={onCancelEdit}
		/>
	)
}

/** Types `text` into the composer as the user. */
async function typeInto(container: HTMLElement, text: string) {
	const user = setupUser()

	await user.type(getSlot<HTMLTextAreaElement>(container, 'chat-prompt'), text)

	return user
}

const options = () => screen.queryAllByRole('option').map((option) => option.textContent)

describe('ChatPrompt picker', () => {
	it('opens a listbox of the source at its trigger, named by the source', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		await typeInto(container, 'Compare @')

		expect(screen.getByRole('listbox', { name: 'Datasets' })).toBeInTheDocument()

		expect(options()).toEqual(['Late stops', 'Routes', 'Depots'])
	})

	it('names the popup on the textbox, which keeps its role and the focus', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		const textarea = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		expect(textarea).toHaveAttribute('aria-autocomplete', 'list')

		expect(textarea).toHaveAttribute('aria-haspopup', 'listbox')

		expect(textarea).not.toHaveAttribute('aria-controls')

		await typeInto(container, '@')

		expect(textarea).toControl(screen.getByRole('listbox'))

		expect(textarea).toHaveFocus()

		// The top match has the highlight, so Enter chooses what the reader sees first.
		expect(textarea).toHaveActiveDescendant(screen.getAllByRole('option')[0])
	})

	it('filters by the query between the trigger and the caret', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		await typeInto(container, '@ro')

		expect(options()).toEqual(['Routes'])
	})

	it('chooses on Enter: the quote replaces the query, and the draft holds a citation', async () => {
		const onDraft = vi.fn()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Composer sources={[datasets]} onDraft={onDraft} onSubmit={onSubmit} />,
		)

		const user = await typeInto(container, 'Compare @ro')

		await user.keyboard('{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onDraft).toHaveBeenLastCalledWith('Compare @Routes ', [
			expect.objectContaining({
				start: 8,
				end: 15,
				quote: '@Routes',
				target: 'dataset',
				selector: { dataset: 'routes' },
			}),
		])

		expect(getSlot<HTMLTextAreaElement>(container, 'chat-prompt').value).toBe('Compare @Routes ')

		expect(screen.queryByRole('listbox')).toBeNull()
	})

	it('puts the caret after a choice that leaves the draft as it was', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		const user = await typeInto(container, 'see  now')

		await user.keyboard('{ArrowLeft>4/}@Routes{Enter}')

		const textarea = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		expect(textarea.value).toBe('see @Routes now')

		expect(textarea.selectionStart).toBe(12)

		expect(textarea.selectionEnd).toBe(12)

		// The next keys go in one after the other.
		await user.keyboard('abc')

		expect(textarea.value).toBe('see @Routes abcnow')
	})

	it('highlights the top match of a source that gives the same list on the second open', async () => {
		const onDraft = vi.fn()

		const onSubmit = vi.fn()

		const source: ChatPromptSource = { ...datasets, search: () => ITEMS }

		const { container } = renderUI(
			<Composer sources={[source]} onDraft={onDraft} onSubmit={onSubmit} />,
		)

		const user = await typeInto(container, '@')

		await user.keyboard('{Enter}')

		const textarea = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		await user.clear(textarea)

		await user.keyboard('@')

		expect(textarea).toHaveActiveDescendant(screen.getAllByRole('option')[0])

		await user.keyboard('{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()

		expect(textarea.value).toBe('@Late stops ')
	})

	it('opens again on a Backspace at the end of a choice, with the rest of its label', async () => {
		const onDraft = vi.fn()

		const { container } = renderUI(<Composer sources={[datasets]} onDraft={onDraft} />)

		const user = await typeInto(container, '@late')

		await user.keyboard('{Enter}')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		// The first Backspace deletes the space after the quote, and the citation holds.
		await user.keyboard('{Backspace}')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		await user.keyboard('{Backspace}')

		expect(onDraft).toHaveBeenLastCalledWith('@Late stop', [])

		expect(screen.getByRole('listbox', { name: 'Datasets' })).toBeInTheDocument()

		expect(options()).toEqual(['Late stops'])

		await user.keyboard('{Backspace>9/}')

		expect(options()).toEqual(['Late stops', 'Routes', 'Depots'])

		// The reader chooses again, and the quote takes the place of all of the query.
		await user.keyboard('{ArrowDown}{Enter}')

		expect(onDraft).toHaveBeenLastCalledWith('@Routes ', [
			expect.objectContaining({ start: 0, end: 7, quote: '@Routes' }),
		])
	})

	it('closes the picker that a Backspace opened at a space after the label', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		const user = await typeInto(container, '@late')

		await user.keyboard('{Enter}{Backspace}{Backspace}')

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		await user.keyboard('s and')

		expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

		expect(getSlot<HTMLTextAreaElement>(container, 'chat-prompt').value).toBe('@Late stops and')
	})

	it('moves the highlight with the arrows and chooses on Tab', async () => {
		const onDraft = vi.fn()

		const { container } = renderUI(<Composer sources={[datasets]} onDraft={onDraft} />)

		const user = await typeInto(container, '@')

		await user.keyboard('{ArrowDown}{ArrowDown}{Tab}')

		expect(onDraft).toHaveBeenLastCalledWith('@Depots ', [
			expect.objectContaining({ quote: '@Depots' }),
		])
	})

	it('chooses on a press, and the textarea keeps the focus', async () => {
		const onDraft = vi.fn()

		const { container } = renderUI(<Composer sources={[datasets]} onDraft={onDraft} />)

		const user = await typeInto(container, '@')

		await user.click(screen.getByRole('option', { name: 'Depots' }))

		expect(onDraft).toHaveBeenLastCalledWith('@Depots ', [
			expect.objectContaining({ quote: '@Depots' }),
		])

		expect(getSlot(container, 'chat-prompt')).toHaveFocus()
	})

	it('submits on Enter while no option has the highlight', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(<Composer sources={[datasets]} onSubmit={onSubmit} />)

		const user = await typeInto(container, 'Ask @zzz')

		expect(options()).toEqual([])

		await user.keyboard('{Enter}')

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('closes on Escape until the next edit of the draft', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		const user = await typeInto(container, '@ro')

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('listbox')).toBeNull()

		// A move of the caret in the trigger keeps the dismissal.
		await user.keyboard('{ArrowLeft}{ArrowRight}')

		expect(screen.queryByRole('listbox')).toBeNull()

		await user.keyboard('u')

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		await user.keyboard('{Escape}{Backspace}')

		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	it('takes Escape before onEscape', async () => {
		const onCancelEdit = vi.fn()

		const { container } = renderUI(<Composer sources={[datasets]} onCancelEdit={onCancelEdit} />)

		const user = await typeInto(container, '@ro')

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('listbox')).toBeNull()

		expect(onCancelEdit).not.toHaveBeenCalled()

		// With the picker closed, the next Escape calls onEscape.
		await user.keyboard('{Escape}')

		expect(onCancelEdit).toHaveBeenCalledOnce()
	})

	it('opens a command source only at the start of the draft', async () => {
		const { container } = renderUI(<Composer sources={[datasets, commands]} />)

		const user = await typeInto(container, 'a /')

		expect(screen.queryByRole('listbox')).toBeNull()

		await user.clear(getSlot(container, 'chat-prompt'))

		await user.keyboard('/')

		expect(screen.getByRole('listbox', { name: 'Commands' })).toBeInTheDocument()
	})

	it('does not open at a quote that the reader typed after a choice', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		const user = await typeInto(container, '@ro')

		await user.keyboard('{Enter}')

		// The caret is after the space that follows the citation.
		expect(screen.queryByRole('listbox')).toBeNull()

		await user.keyboard('{ArrowLeft}')

		// The caret is at the end of the citation, which is a choice and not a query.
		expect(screen.queryByRole('listbox')).toBeNull()
	})

	it('says that an async source loads, and then shows its items', async () => {
		const pending = deferred<readonly ChatPromptItem[]>()

		const source: ChatPromptSource = { ...datasets, search: () => pending.promise }

		const { container } = renderUI(<Composer sources={[source]} />)

		await typeInto(container, '@')

		expect(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true')

		expect(getSlot(document.body, 'chat-prompt-picker-status')).toHaveTextContent('Loading')

		pending.resolve(ITEMS)

		await waitFor(() => expect(options()).toEqual(['Late stops', 'Routes', 'Depots']))

		expect(screen.getByRole('listbox')).not.toHaveAttribute('aria-busy')
	})

	it('says that a source holds no item, and that a source failed', async () => {
		const empty: ChatPromptSource = { ...datasets, search: () => [] }

		const { container, unmount } = renderUI(<Composer sources={[empty]} />)

		await typeInto(container, '@')

		expect(getSlot(document.body, 'chat-prompt-picker-status')).toHaveTextContent('No results')

		unmount()

		const failing: ChatPromptSource = {
			...datasets,
			search: () => Promise.reject(new Error('down')),
		}

		const second = renderUI(<Composer sources={[failing]} />)

		await typeInto(second.container, '@')

		await waitFor(() =>
			expect(getSlot(document.body, 'chat-prompt-picker-status')).toHaveTextContent(
				'Could not load the choices',
			),
		)
	})

	it('speaks the status through the shared announcer', async () => {
		const empty: ChatPromptSource = { ...datasets, search: () => [] }

		const { container } = renderUI(<Composer sources={[empty]} />)

		await typeInto(container, '@')

		// The panel mounts with the text, so the announcer speaks it.
		await expectAnnouncement('No results')

		// The line in the panel is plain text, so the status is not spoken two times.
		expect(getSlot(document.body, 'chat-prompt-picker-status').tagName).toBe('P')
	})

	it('aborts the search of a query that changed, and drops its result', async () => {
		const searches: {
			query: string
			signal: AbortSignal
			done: ReturnType<typeof deferred<readonly ChatPromptItem[]>>
		}[] = []

		const source: ChatPromptSource = {
			...datasets,
			search: (query, signal) => {
				const done = deferred<readonly ChatPromptItem[]>()

				searches.push({ query, signal, done })

				return done.promise
			},
		}

		const { container } = renderUI(<Composer sources={[source]} />)

		await typeInto(container, '@r')

		const first = searches.find((s) => s.query === '')

		const last = searches.at(-1)

		expect(first?.signal.aborted).toBe(true)

		expect(last?.query).toBe('r')

		last?.done.resolve(ITEMS.slice(1, 2))

		await waitFor(() => expect(options()).toEqual(['Routes']))

		// The stale answer lands after the fresh one and changes nothing.
		first?.done.resolve(ITEMS)

		await Promise.resolve()

		expect(options()).toEqual(['Routes'])
	})

	it('shows no item of another trigger while the next one loads', async () => {
		const searches: ReturnType<typeof deferred<readonly ChatPromptItem[]>>[] = []

		const source: ChatPromptSource = {
			...datasets,
			search: () => {
				const done = deferred<readonly ChatPromptItem[]>()

				searches.push(done)

				return done.promise
			},
		}

		const onSubmit = vi.fn()

		const { container } = renderUI(<Composer sources={[source]} onSubmit={onSubmit} />)

		const user = await typeInto(container, '@')

		searches.at(-1)?.resolve(ITEMS.slice(2))

		await waitFor(() => expect(options()).toEqual(['Depots']))

		await user.keyboard('{Enter}')

		// A new trigger of the same source: its search has not answered yet.
		await user.keyboard('@')

		expect(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true')

		expect(options()).toEqual([])

		// No stale option has the highlight, and the list loads, so Enter does nothing.
		await user.keyboard('{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()

		expect(getSlot<HTMLTextAreaElement>(container, 'chat-prompt').value).toBe('@Depots @')
	})

	it('chooses no item of the last query while the next query loads, and does not send', async () => {
		const searches: ReturnType<typeof deferred<readonly ChatPromptItem[]>>[] = []

		const source: ChatPromptSource = {
			...datasets,
			search: () => {
				const done = deferred<readonly ChatPromptItem[]>()

				searches.push(done)

				return done.promise
			},
		}

		const onDraft = vi.fn()

		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Composer sources={[source]} onDraft={onDraft} onSubmit={onSubmit} />,
		)

		const user = await typeInto(container, '@')

		searches.at(-1)?.resolve(ITEMS)

		await waitFor(() => expect(options()).toEqual(['Late stops', 'Routes', 'Depots']))

		// The query changes, and the items of the last one stay while it loads.
		await user.keyboard('d')

		expect(options()).toEqual(['Late stops', 'Routes', 'Depots'])

		const textarea = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		// `fireEvent` gives `false` when a handler cancels the key.
		expect(fireEvent.keyDown(textarea, { key: 'Enter' })).toBe(false)

		// Tab does not move the focus out of the composer.
		expect(fireEvent.keyDown(textarea, { key: 'Tab' })).toBe(false)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onDraft).toHaveBeenLastCalledWith('@d', [])

		// The answer of the query lands, and Enter chooses from it.
		searches.at(-1)?.resolve(ITEMS.slice(2))

		await waitFor(() => expect(options()).toEqual(['Depots']))

		await user.keyboard('{Enter}')

		expect(onDraft).toHaveBeenLastCalledWith('@Depots ', [
			expect.objectContaining({ quote: '@Depots' }),
		])
	})

	it('does not send on Enter while the first query of a trigger loads', async () => {
		const searches: ReturnType<typeof deferred<readonly ChatPromptItem[]>>[] = []

		const source: ChatPromptSource = {
			...datasets,
			search: () => {
				const done = deferred<readonly ChatPromptItem[]>()

				searches.push(done)

				return done.promise
			},
		}

		const onSubmit = vi.fn()

		const { container } = renderUI(<Composer sources={[source]} onSubmit={onSubmit} />)

		const user = await typeInto(container, 'Show @La')

		// The list holds no item yet.
		expect(options()).toEqual([])

		await user.keyboard('{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()

		expect(getSlot<HTMLTextAreaElement>(container, 'chat-prompt').value).toBe('Show @La')
	})

	it('leaves the arrows to the textarea while the list holds no option', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		await typeInto(container, 'one{Shift>}{Enter}{/Shift}see @zzz')

		expect(screen.getByRole('listbox')).toBeInTheDocument()

		expect(options()).toEqual([])

		const textarea = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		// `fireEvent` gives `false` when a handler cancels the key.
		expect(fireEvent.keyDown(textarea, { key: 'ArrowUp' })).toBe(true)

		expect(fireEvent.keyDown(textarea, { key: 'ArrowDown' })).toBe(true)
	})

	it('has no axe violation while open', async () => {
		const { container } = renderUI(<Composer sources={[datasets]} />)

		await typeInto(container, '@')

		expect(await axe(document.body)).toHaveNoViolations()
	})
})
