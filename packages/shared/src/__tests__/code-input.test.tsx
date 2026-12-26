// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { Field, Label } from 'ui/fieldset'
import { Form } from 'ui/modules/form'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { CodeInput } from '../auth/code-input'

/** Renders the field in a form that holds `code`, and gives the submit spy and the edits. */
function renderCode({ code = '', autoSubmit }: { code?: string; autoSubmit?: boolean } = {}) {
	const onSubmit = vi.fn()

	render(
		<UIProvider>
			<Form
				defaultValues={{ code }}
				onSubmit={(values) => {
					onSubmit(values.code)

					return { fieldErrors: { code: 'Refused.' } }
				}}
			>
				<Field name="code">
					<Label>Code</Label>
					<CodeInput autoSubmit={autoSubmit} />
				</Field>
			</Form>
		</UIProvider>,
	)

	/** Makes one edit. An autofill of some browsers gives no `inputType`. */
	const edit = (value: string, inputType?: string) =>
		act(async () => {
			fireEvent.input(screen.getByLabelText('Code'), { target: { value }, inputType })
		})

	return { onSubmit, edit }
}

describe('CodeInput', () => {
	it.each([
		['a paste', '123456', 'insertFromPaste'],
		['a paste with a space', '123 456', 'insertFromPaste'],
		['an autofill', '123456', undefined],
		['an autofill that says it is text', '123456', 'insertText'],
	])('submits the code of %s', async (_, value, inputType) => {
		const { onSubmit, edit } = renderCode()

		await edit(value, inputType)

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(value)
	})

	it('does not submit typed digits', async () => {
		const { onSubmit, edit } = renderCode()

		for (const value of ['1', '12', '123', '1234', '12345', '123456']) {
			await edit(value, 'insertText')
		}

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('does not submit the corrections of a refused code', async () => {
		const { onSubmit, edit } = renderCode()

		await edit('123456', 'insertFromPaste')

		onSubmit.mockClear()

		await edit('13456', 'deleteContentBackward')

		await edit('193456', 'insertText')

		// A key over one selected digit.
		await edit('193856', 'insertText')

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('does not submit when a deletion leaves six digits', async () => {
		const { onSubmit, edit } = renderCode({ code: '1234567' })

		await edit('124567', 'deleteContentBackward')

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it.each([
		['pasted', '123457', 'insertFromPaste'],
		['autofilled', '908172', undefined],
	])('submits a new code that is %s over a refused one', async (_, value, inputType) => {
		const { onSubmit, edit } = renderCode({ code: '123456' })

		await edit(value, inputType)

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(value)
	})

	it('submits an autofill that repeats the typed digits', async () => {
		const { onSubmit, edit } = renderCode({ code: '123' })

		await edit('123123')

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith('123123')
	})

	it.each(['12345', '1234567', 'abc123'])('does not submit the paste of "%s"', async (value) => {
		const { onSubmit, edit } = renderCode()

		await edit(value, 'insertFromPaste')

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it.each(['historyUndo', 'historyRedo'])(
		'does not submit the code that %s gives',
		async (type) => {
			const { onSubmit, edit } = renderCode()

			await edit('123456', type)

			expect(onSubmit).not.toHaveBeenCalled()
		},
	)

	it('does not submit a code from before the hydration, and submits a later paste', async () => {
		const onSubmit = vi.fn()

		const form = (
			<UIProvider>
				<Form defaultValues={{ code: '' }} onSubmit={({ code }) => onSubmit(code)}>
					<Field name="code">
						<Label>Code</Label>
						<CodeInput />
					</Field>
				</Form>
			</UIProvider>
		)

		const container = document.body.appendChild(document.createElement('div'))

		container.innerHTML = renderToString(form)

		const field = screen.getByLabelText<HTMLInputElement>('Code')

		field.value = '123456'

		await act(async () => {
			render(form, { container, hydrate: true })
		})

		expect(field).toHaveValue('123456')

		expect(onSubmit).not.toHaveBeenCalled()

		await act(async () => {
			fireEvent.input(field, { target: { value: '908172' }, inputType: 'insertFromPaste' })
		})

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith('908172')
	})

	it('does not submit a paste with `autoSubmit` off', async () => {
		const { onSubmit, edit } = renderCode({ autoSubmit: false })

		await edit('123456', 'insertFromPaste')

		expect(onSubmit).not.toHaveBeenCalled()
	})
})
