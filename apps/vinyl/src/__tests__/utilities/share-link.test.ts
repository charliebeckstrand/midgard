// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { shareLink } from '../../utilities/share-link'

const URL = 'https://vinyl.test/collection/c1'

const share = vi.fn<(data: ShareData) => Promise<void>>()

const writeText = vi.fn<(text: string) => Promise<void>>()

/** Gives the browser a share sheet, or none. */
function setSheet(canShare: boolean) {
	vi.stubGlobal('navigator', {
		clipboard: { writeText },
		...(canShare && { canShare: () => true, share }),
	})
}

beforeEach(() => {
	share.mockReset().mockResolvedValue()

	writeText.mockReset().mockResolvedValue()

	return () => vi.unstubAllGlobals()
})

it('gives the link to the share sheet', async () => {
	setSheet(true)

	expect(await shareLink(URL)).toBe('shared')

	expect(share).toHaveBeenCalledWith({ url: URL })

	expect(writeText).not.toHaveBeenCalled()
})

it('copies nothing when the reader closes the sheet', async () => {
	setSheet(true)

	share.mockRejectedValue(new DOMException('closed', 'AbortError'))

	expect(await shareLink(URL)).toBe('shared')

	expect(writeText).not.toHaveBeenCalled()
})

it('copies the link when the sheet fails', async () => {
	setSheet(true)

	share.mockRejectedValue(new DOMException('no', 'NotAllowedError'))

	expect(await shareLink(URL)).toBe('copied')
})

it('copies the link where the browser has no sheet', async () => {
	setSheet(false)

	expect(await shareLink(URL)).toBe('copied')

	expect(writeText).toHaveBeenCalledWith(URL)
})

it('tells when the clipboard refuses the link', async () => {
	setSheet(false)

	writeText.mockRejectedValue(new DOMException('no', 'NotAllowedError'))

	expect(await shareLink(URL)).toBe('failed')
})
