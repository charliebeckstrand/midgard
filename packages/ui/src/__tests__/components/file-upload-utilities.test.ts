// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	describeSelection,
	formatFileNames,
	formatFileSize,
	matchesAccept,
	partitionFiles,
	selectionSummary,
} from '../../components/file-upload/file-upload-utilities'
import { intlEn } from '../../primitives/intl/intl-catalog'

// File.size is the byte length of its parts; a string of length n yields size n.
const fileOfSize = (name: string, size: number) => new File(['x'.repeat(size)], name)

describe('formatFileNames', () => {
	it('returns undefined when no files are provided', () => {
		expect(formatFileNames([])).toBeUndefined()
	})

	it('returns the lone filename for a single-file selection', () => {
		const file = new File(['x'], 'report.pdf', { type: 'application/pdf' })

		expect(formatFileNames([file])).toBe('report.pdf')
	})

	it('joins multiple filenames with a comma and space', () => {
		const a = new File(['a'], 'a.txt')

		const b = new File(['b'], 'b.txt')

		const c = new File(['c'], 'c.txt')

		expect(formatFileNames([a, b, c])).toBe('a.txt, b.txt, c.txt')
	})
})

describe('selectionSummary', () => {
	it('returns undefined when no files are provided', () => {
		expect(selectionSummary(intlEn, [], true)).toBeUndefined()
	})

	it('returns the lone filename for a single-file selection', () => {
		const file = new File(['x'], 'report.pdf')

		expect(selectionSummary(intlEn, [file], false)).toBe('report.pdf')

		expect(selectionSummary(intlEn, [file], true)).toBe('report.pdf')
	})

	it('joins names when multiple files are selected but multiple is falsy', () => {
		const a = new File(['a'], 'a.txt')

		const b = new File(['b'], 'b.txt')

		expect(selectionSummary(intlEn, [a, b], false)).toBe('a.txt, b.txt')
	})

	it('summarizes as "x files selected" once multiple yields more than one file', () => {
		const a = new File(['a'], 'a.txt')

		const b = new File(['b'], 'b.txt')

		const c = new File(['c'], 'c.txt')

		expect(selectionSummary(intlEn, [a, b, c], true)).toBe('3 files selected')
	})
})

describe('partitionFiles', () => {
	it('accepts everything when no constraints are set', () => {
		const files = [fileOfSize('a.txt', 10), fileOfSize('b.txt', 9_001)]

		const { accepted, rejected } = partitionFiles(files, {})

		expect(accepted).toEqual(files)

		expect(rejected).toEqual([])
	})

	it('rejects files over maxSize with reason "size", keeping the rest', () => {
		const small = fileOfSize('small.txt', 50)

		const big = fileOfSize('big.txt', 200)

		const { accepted, rejected } = partitionFiles([small, big], { maxSize: 100 })

		expect(accepted).toEqual([small])

		expect(rejected).toEqual([{ file: big, reason: 'size' }])
	})

	it('treats a file exactly at maxSize as accepted', () => {
		const exact = fileOfSize('exact.txt', 100)

		const { accepted, rejected } = partitionFiles([exact], { maxSize: 100 })

		expect(accepted).toEqual([exact])

		expect(rejected).toEqual([])
	})

	it.for([
		[2, ['a.txt', 'b.txt'], ['c.txt']],
		[0, [], ['a.txt', 'b.txt', 'c.txt']],
	] as const)(
		'caps at maxCount %d and rejects the overflow with reason "count" in order',
		([maxCount, kept, over]) => {
			const files = ['a.txt', 'b.txt', 'c.txt'].map((name) => fileOfSize(name, 1))

			const { accepted, rejected } = partitionFiles(files, { maxCount })

			expect(accepted.map((file) => file.name)).toEqual(kept)

			expect(rejected.map(({ file, reason }) => `${file.name} ${reason}`)).toEqual(
				over.map((name) => `${name} count`),
			)
		},
	)

	it('applies maxCount to the survivors of maxSize, not the raw selection', () => {
		const big = fileOfSize('big.txt', 500)

		const a = fileOfSize('a.txt', 10)

		const b = fileOfSize('b.txt', 10)

		// big is dropped for size first, so a and b both fit under maxCount: 2.
		const { accepted, rejected } = partitionFiles([big, a, b], { maxSize: 100, maxCount: 2 })

		expect(accepted).toEqual([a, b])

		expect(rejected).toEqual([{ file: big, reason: 'size' }])
	})

	it('rejects files outside accept with reason "type" before size and count', () => {
		const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' })

		const png = new File(['x'], 'a.png', { type: 'image/png' })

		const { accepted, rejected } = partitionFiles([pdf, png], { accept: 'image/*', maxCount: 1 })

		expect(accepted).toEqual([png])

		expect(rejected).toEqual([{ file: pdf, reason: 'type' }])
	})
})

describe('matchesAccept', () => {
	it.for([
		['Photo.PNG', 'image/png', undefined, true],
		['Photo.PNG', 'image/png', ' , ', true],
		['Photo.PNG', 'image/png', 'image/*', true],
		['Photo.PNG', 'image/png', 'IMAGE/PNG', true],
		['Photo.PNG', 'image/png', '*/*', true],
		['notes', '', '*/*', true],
		['Photo.PNG', 'image/png', '.pdf, .png', true],
		['Photo.PNG', 'image/png', 'video/*,application/pdf,.jpg', false],
		['photo.png.exe', 'application/x-msdownload', '.png', false],
		['photo', 'imagex/png', 'image/*', false],
	] as const)('matches %s (%s) against %j: %s', ([name, type, accept, matches]) => {
		expect(matchesAccept(new File(['x'], name, { type }), accept)).toBe(matches)
	})
})

describe('formatFileSize', () => {
	it.for([
		[1, '1 byte'],
		[999, '999 byte'],
		[1_000, '1 kB'],
		[1_500_000, '1.5 MB'],
		[1_000_000, '1 MB'],
		[2_000_000_000, '2 GB'],
	] as const)('formats %d bytes as %s', ([bytes, text]) => {
		expect(formatFileSize(intlEn, bytes)).toBe(text)
	})
})

describe('describeSelection', () => {
	it('gives the limit that each refusal enforces', () => {
		const text = describeSelection(
			intlEn,
			{
				accepted: [],
				rejected: [
					{ file: new File(['x'], 'scan.tiff'), reason: 'type' },
					{ file: fileOfSize('photo.png', 3), reason: 'size' },
					{ file: new File(['x'], 'extra.png'), reason: 'count' },
				],
			},
			{ accept: 'image/png, .jpg, ', maxSize: 2_000_000, maxCount: 2 },
		)

		expect(text).toBe(
			[
				'scan.tiff is not an accepted file type. Accepted types: image/png, .jpg',
				'photo.png is too large. The limit is 2 MB',
				'extra.png is over the file limit. The limit is 2 files',
			].join('. '),
		)
	})
})
