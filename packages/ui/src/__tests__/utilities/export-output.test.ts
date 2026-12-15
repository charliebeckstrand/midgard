import { describe, expect, it, vi } from 'vitest'
import { copyRichText, copyText } from '../../utilities/export-output'

/** Stubs `navigator.clipboard` with spies, or removes it. */
function stubClipboard(clipboard?: { writeText?: unknown; write?: unknown }) {
	vi.stubGlobal('navigator', { ...navigator, clipboard })
}

describe('copyText', () => {
	it('writes the text to the clipboard', () => {
		const writeText = vi.fn(() => Promise.resolve())

		stubClipboard({ writeText })

		copyText('A\tB')

		expect(writeText).toHaveBeenCalledWith('A\tB')
	})

	it('does nothing where the browser has no clipboard', () => {
		stubClipboard(undefined)

		expect(() => copyText('A')).not.toThrow()
	})
})

describe('copyRichText', () => {
	it('writes the text and its HTML form as one item', async () => {
		const write = vi.fn((_items: ClipboardItem[]) => Promise.resolve())

		stubClipboard({ write, writeText: vi.fn() })

		vi.stubGlobal(
			'ClipboardItem',
			class {
				data: Record<string, Blob>

				constructor(data: Record<string, Blob>) {
					this.data = data
				}
			},
		)

		copyRichText('A', '<b>A</b>')

		const items = write.mock.calls[0]?.[0] as unknown as
			| { data: Record<string, Blob> }[]
			| undefined

		const item = items?.[0]

		expect(await item?.data['text/plain']?.text()).toBe('A')

		expect(await item?.data['text/html']?.text()).toBe('<b>A</b>')
	})

	it('writes the text alone where the browser has no clipboard item', () => {
		const writeText = vi.fn(() => Promise.resolve())

		stubClipboard({ write: vi.fn(), writeText })

		vi.stubGlobal('ClipboardItem', undefined)

		copyRichText('A', '<b>A</b>')

		expect(writeText).toHaveBeenCalledWith('A')
	})
})
