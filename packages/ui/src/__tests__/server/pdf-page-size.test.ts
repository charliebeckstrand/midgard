// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readPdfPageSize } from '../../server/pdf-page-size'

// A server reads the size of the page that a PdfViewer shows first, so the
// first paint reserves the box of that page (CONVENTIONS §3.13).

/** Writes a PDF file with one page for each set of page keys, with a correct xref table. */
function makePdf(pages: string[]): Uint8Array<ArrayBuffer> {
	const kids = pages.map((_, index) => `${index + 3} 0 R`).join(' ')

	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
		...pages.map((keys) => `<< /Type /Page /Parent 2 0 R ${keys} >>`),
	]

	let body = '%PDF-1.7\n'

	const offsets = objects.map((object, index) => {
		const offset = body.length

		body += `${index + 1} 0 obj\n${object}\nendobj\n`

		return offset
	})

	const xref = body.length

	body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`

	for (const offset of offsets) body += `${String(offset).padStart(10, '0')} 00000 n \n`

	body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`

	return new TextEncoder().encode(body)
}

const LETTER = '/MediaBox [0 0 612 792]'

const A4 = '/MediaBox [0 0 595 842]'

describe('readPdfPageSize', () => {
	it('reads the size of the first page in points', async () => {
		expect(await readPdfPageSize(makePdf([A4, LETTER]))).toEqual({ width: 595, height: 842 })
	})

	it('reads the page that the caller gives', async () => {
		expect(await readPdfPageSize(makePdf([A4, LETTER]), { page: 2 })).toEqual({
			width: 612,
			height: 792,
		})
	})

	it('turns the size by the rotation of the page', async () => {
		expect(await readPdfPageSize(makePdf([`${A4} /Rotate 90`]))).toEqual({
			width: 842,
			height: 595,
		})
	})

	it('reads the crop box, which the viewer shows', async () => {
		expect(await readPdfPageSize(makePdf([`${A4} /CropBox [50 50 400 500]`]))).toEqual({
			width: 350,
			height: 450,
		})
	})

	it('reads an ArrayBuffer', async () => {
		const { buffer } = makePdf([A4])

		expect(await readPdfPageSize(buffer)).toEqual({ width: 595, height: 842 })

		expect(buffer.byteLength, 'the buffer of the caller is not detached').toBeGreaterThan(0)
	})

	it('leaves the bytes of the caller usable', async () => {
		const data = makePdf([A4])

		const length = data.byteLength

		await readPdfPageSize(data)

		expect(data.byteLength).toBe(length)

		expect(await readPdfPageSize(data)).toEqual({ width: 595, height: 842 })
	})

	it('gives null for a page that the file does not have', async () => {
		expect(await readPdfPageSize(makePdf([A4]), { page: 2 })).toBeNull()
	})

	it('gives null for bytes that are not a PDF', async () => {
		expect(await readPdfPageSize(new TextEncoder().encode('not a pdf'))).toBeNull()
	})
})
