import { act } from '@testing-library/react'
import { Activity } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Input } from '../../components/input'
import type { FormProps } from '../../modules/form'
import { Form, FormError, FormReset, FormSubmit } from '../../modules/form'
import { deferred, fireEvent, getSlot, renderUI, screen } from '../helpers'

describe('FormSubmit', () => {
	it('renders a submit button with data-slot="form-submit"', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }}>
				<FormSubmit>Save</FormSubmit>
			</Form>,
		)

		const button = getSlot(container, 'form-submit')

		expect(button.tagName).toBe('BUTTON')

		expect(button).toHaveAttribute('type', 'submit')

		expect(button).not.toHaveAttribute('aria-busy')
	})

	it('shows the loading state while a submit is in flight', async () => {
		const pending = deferred<void>()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise}>
				<FormSubmit>Save</FormSubmit>
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(getSlot(container, 'form-submit')).toHaveAttribute('aria-busy', 'true')

		await act(async () => {
			pending.resolve()
		})

		expect(getSlot(container, 'form-submit')).not.toHaveAttribute('aria-busy')
	})

	it('takes the loading state from its prop as well', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }}>
				<FormSubmit loading>Save</FormSubmit>
			</Form>,
		)

		expect(getSlot(container, 'form-submit')).toHaveAttribute('aria-busy', 'true')
	})

	it('renders a plain submit button outside a Form', () => {
		const { container } = renderUI(<FormSubmit>Save</FormSubmit>)

		expect(getSlot(container, 'form-submit')).toHaveAttribute('type', 'submit')
	})
})

describe('FormReset', () => {
	it('is aria-disabled while the form is clean, and stays enabled', () => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }}>
				<FormReset>Discard</FormReset>
			</Form>,
		)

		const button = getSlot(container, 'form-reset')

		expect(button).toHaveAttribute('type', 'reset')

		expect(button).toHaveAttribute('aria-disabled', 'true')

		expect(button).toHaveAttribute('data-disabled')

		expect(button).toBeEnabled()
	})

	it('resets a dirty form, and turns aria-disabled again', () => {
		const onReset = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} onReset={onReset}>
				<Input name="name" />
				<FormReset>Discard</FormReset>
			</Form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'input')

		fireEvent.change(input, { target: { value: 'Jane' } })

		const button = getSlot(container, 'form-reset')

		expect(button).not.toHaveAttribute('aria-disabled')

		fireEvent.click(button)

		expect(onReset).toHaveBeenCalledOnce()

		expect(input.value).toBe('')

		expect(button).toHaveAttribute('aria-disabled', 'true')
	})

	it.each<
		[string, Partial<FormProps<{ name: string }>>, shown: (container: HTMLElement) => boolean]
	>([
		[
			'a field',
			{ validate: { name: () => 'Enter a name.' } },
			(container) => getSlot(container, 'input').matches('[aria-invalid="true"]'),
		],
		[
			'the whole form',
			{ onSubmit: () => ({ formError: 'Not saved.' }) },
			() => screen.queryByRole('alert') !== null,
		],
	])('clears the issue of %s on a form with no change', async (_, props, shown) => {
		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} {...props}>
				<FormError />
				<Input name="name" />
				<FormReset>Discard</FormReset>
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(shown(container)).toBe(true)

		const button = getSlot(container, 'form-reset')

		expect(button).not.toHaveAttribute('aria-disabled')

		fireEvent.click(button)

		expect(shown(container)).toBe(false)

		expect(button).toHaveAttribute('aria-disabled', 'true')
	})

	it('goes back to the values that the last submit saved', async () => {
		const { container } = renderUI(
			<Form<{ name: string }> defaultValues={{ name: 'A' }} onSubmit={() => {}}>
				<Input name="name" aria-label="Name" />
				<FormReset>Reset</FormReset>
			</Form>,
		)

		const input = screen.getByLabelText('Name')

		fireEvent.change(input, { target: { value: 'B' } })

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(screen.getByText('Reset').closest('button')).toHaveAttribute('aria-disabled', 'true')

		fireEvent.change(input, { target: { value: 'C' } })

		fireEvent.click(screen.getByText('Reset'))

		expect(input).toHaveValue('B')
	})

	it('goes back to the first values when the handler resets the form', async () => {
		const { container } = renderUI(
			<Form<{ name: string }>
				defaultValues={{ name: '' }}
				onSubmit={(_, helpers) => helpers.reset()}
			>
				<Input name="name" aria-label="Name" />
				<FormReset>Reset</FormReset>
			</Form>,
		)

		const input = screen.getByLabelText('Name')

		fireEvent.change(input, { target: { value: 'B' } })

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(input).toHaveValue('')

		expect(screen.getByText('Reset').closest('button')).toHaveAttribute('aria-disabled', 'true')
	})

	it('goes back to the first values when onSettled resets the form', async () => {
		const { container } = renderUI(
			<Form<{ name: string }>
				defaultValues={{ name: '' }}
				onSettled={() => (getSlot(document.body, 'form') as HTMLFormElement).reset()}
			>
				<Input name="name" aria-label="Name" />
			</Form>,
		)

		const input = screen.getByLabelText('Name')

		fireEvent.change(input, { target: { value: 'B' } })

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(input).toHaveValue('')
	})

	it('is aria-disabled after a return that takes back the issue of a helper', async () => {
		const { container } = renderUI(
			<Form<{ name: string }>
				defaultValues={{ name: 'A' }}
				onSubmit={(_, helpers) => {
					helpers.setErrors({ name: 'Taken.' })

					return { fieldErrors: { name: undefined } }
				}}
			>
				<Input name="name" aria-label="Name" />
				<FormReset>Reset</FormReset>
			</Form>,
		)

		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'B' } })

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(screen.getByText('Reset').closest('button')).toHaveAttribute('aria-disabled', 'true')
	})

	it('goes back to the values that a submit saved while the form was hidden', async () => {
		const save = deferred<void>()

		const form = (mode: 'visible' | 'hidden') => (
			<Activity mode={mode}>
				<Form<{ name: string }> defaultValues={{ name: 'A' }} onSubmit={() => save.promise}>
					<Input name="name" aria-label="Name" />
					<FormReset>Reset</FormReset>
				</Form>
			</Activity>
		)

		const { container, rerender } = renderUI(form('visible'))

		const input = screen.getByLabelText('Name')

		fireEvent.change(input, { target: { value: 'B' } })

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		rerender(form('hidden'))

		await act(async () => save.resolve())

		rerender(form('visible'))

		fireEvent.change(input, { target: { value: 'C' } })

		fireEvent.click(screen.getByText('Reset'))

		expect(input).toHaveValue('B')
	})

	it('is aria-disabled while a submit runs, and does not reset the form', async () => {
		const pending = deferred<void>()

		const onReset = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} onSubmit={() => pending.promise} onReset={onReset}>
				<Input name="name" />
				<FormReset>Discard</FormReset>
			</Form>,
		)

		fireEvent.change(getSlot<HTMLInputElement>(container, 'input'), {
			target: { value: 'Jane' },
		})

		const button = getSlot(container, 'form-reset')

		// The control: a dirty form enables the reset.
		expect(button).not.toHaveAttribute('aria-disabled')

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(button).toHaveAttribute('aria-disabled', 'true')

		expect(button).toBeEnabled()

		fireEvent.click(button)

		expect(onReset).not.toHaveBeenCalled()

		await act(async () => {
			pending.resolve()
		})
	})

	it('does not reset a clean form on a click', () => {
		const onReset = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }} onReset={onReset}>
				<FormReset>Discard</FormReset>
			</Form>,
		)

		fireEvent.click(getSlot(container, 'form-reset'))

		expect(onReset).not.toHaveBeenCalled()
	})

	it('runs the consumer onClick first', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ name: '' }}>
				<FormReset onClick={onClick}>Discard</FormReset>
			</Form>,
		)

		fireEvent.click(getSlot(container, 'form-reset'))

		expect(onClick).toHaveBeenCalledOnce()
	})

	it('renders a plain reset button outside a Form', () => {
		const { container } = renderUI(<FormReset>Discard</FormReset>)

		const button = getSlot(container, 'form-reset')

		expect(button).toHaveAttribute('type', 'reset')

		expect(button).not.toHaveAttribute('aria-disabled')
	})
})
