/**
 * Compares two directories of screenshots pixel by pixel, such as the
 * `docs:shoot` output of `main` and of a branch. The `inspect` skill
 * (`.claude/skills/inspect/SKILL.md`) tells how to use it.
 *
 * Chromium decodes and encodes the PNG files, so the script needs no image
 * library. For each file in the two directories, the script prints whether
 * the two images are the same, the count of pixels that differ, and the box
 * of the difference. With `--out`, it writes an image of each difference:
 * the second image, pale, with each pixel that differs in red.
 *
 * ```sh
 * pnpm --filter ui docs:compare <before dir> <after dir>
 * pnpm --filter ui docs:compare <before dir> <after dir> --out <diff dir> --threshold 8
 * ```
 *
 * `--threshold` is the largest difference of a channel, from 0 to 255, that
 * counts as the same. The default is 1: two runs of one build gave a
 * difference of 1 on the antialiased corners of a card in the dark theme. The
 * script exits with 0 only when each file is in the two directories and each
 * pair is the same. Two directories with no PNG file stop the script.
 */

import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import type { Page } from 'playwright'
import { chromium } from 'playwright'

/** The RGBA pixels of an image. */
type Pixels = { width: number; height: number; data: Buffer }

/** Decodes a PNG file in the page. */
async function decode(page: Page, file: string): Promise<Pixels> {
	const png = (await readFile(file)).toString('base64')

	const result = await page.evaluate(async (png) => {
		const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0))

		const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))

		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)

		const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D

		context.drawImage(bitmap, 0, 0)

		const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)

		let binary = ''

		for (const byte of data) binary += String.fromCharCode(byte)

		return { width: bitmap.width, height: bitmap.height, data: btoa(binary) }
	}, png)

	return { ...result, data: Buffer.from(result.data, 'base64') }
}

/** Encodes RGBA pixels as a PNG file in the page. */
async function encode(page: Page, pixels: Pixels): Promise<Buffer> {
	const png = await page.evaluate(
		async ({ width, height, data }) => {
			const bytes = Uint8ClampedArray.from(atob(data), (char) => char.charCodeAt(0))

			const canvas = new OffscreenCanvas(width, height)

			const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D

			context.putImageData(new ImageData(bytes, width, height), 0, 0)

			const blob = await canvas.convertToBlob({ type: 'image/png' })

			let binary = ''

			for (const byte of new Uint8Array(await blob.arrayBuffer()))
				binary += String.fromCharCode(byte)

			return btoa(binary)
		},
		{ width: pixels.width, height: pixels.height, data: pixels.data.toString('base64') },
	)

	return Buffer.from(png, 'base64')
}

/** Whether a channel of the pixel at `index` differs by more than `threshold`. */
function differs(a: Buffer, b: Buffer, index: number, threshold: number): boolean {
	for (let channel = 0; channel < 4; channel++) {
		if (Math.abs((a[index + channel] ?? 0) - (b[index + channel] ?? 0)) > threshold) return true
	}

	return false
}

/**
 * The difference of two images of one size: the count of pixels that differ,
 * their box, and an image of the difference. The image is `after`, pale, with
 * each pixel that differs in red.
 */
function diff(before: Pixels, after: Pixels, threshold: number) {
	const image: Pixels = { ...after, data: Buffer.alloc(after.data.length) }

	let pixels = 0

	let [left, top, right, bottom] = [after.width, after.height, -1, -1]

	for (let index = 0; index < after.data.length; index += 4) {
		if (!differs(before.data, after.data, index, threshold)) {
			for (let channel = 0; channel < 3; channel++) {
				image.data[index + channel] = 255 - (255 - (after.data[index + channel] ?? 0)) / 4
			}

			image.data[index + 3] = 255

			continue
		}

		const x = (index / 4) % after.width

		const y = Math.floor(index / 4 / after.width)

		pixels++

		left = Math.min(left, x)
		top = Math.min(top, y)
		right = Math.max(right, x)
		bottom = Math.max(bottom, y)

		image.data.set([255, 0, 0, 255], index)
	}

	return { pixels, box: `x ${left} to ${right}, y ${top} to ${bottom}`, image }
}

/** The PNG files of a directory, by name. */
async function listImages(directory: string): Promise<string[]> {
	return (await readdir(directory)).filter((name) => name.endsWith('.png')).sort()
}

/** Compares one pair of files, prints the result, and returns whether they are the same. */
async function comparePair(
	page: Page,
	name: string,
	before: string,
	after: string,
	threshold: number,
	out?: string,
): Promise<boolean> {
	const [a, b] = [path.join(before, name), path.join(after, name)]

	if (!existsSync(a) || !existsSync(b)) {
		console.log(`ONLY IN ${existsSync(a) ? 'BEFORE' : 'AFTER'} ${name}`)

		return false
	}

	const [first, second] = [await decode(page, a), await decode(page, b)]

	if (first.width !== second.width || first.height !== second.height) {
		console.log(`SIZE ${name}: ${first.width}x${first.height} and ${second.width}x${second.height}`)

		return false
	}

	const result = diff(first, second, threshold)

	if (result.pixels === 0) return true

	console.log(`DIFF ${name}: ${result.pixels} pixels, ${result.box}`)

	if (out) await writeFile(path.join(out, name), await encode(page, result.image))

	return false
}

async function compare(before: string, after: string, threshold: number, out?: string) {
	const [beforeNames, afterNames] = await Promise.all([listImages(before), listImages(after)])

	const names = [...new Set([...beforeNames, ...afterNames])].sort()

	if (names.length === 0) throw new Error('docs:compare: the two directories hold no PNG file.')

	if (out) await mkdir(out, { recursive: true })

	const browser = await chromium.launch()

	let same = 0

	try {
		const page = await browser.newPage()

		for (const name of names) {
			if (await comparePair(page, name, before, after, threshold, out)) same++
		}
	} finally {
		await browser.close()
	}

	console.log(`${same} same, ${names.length - same} differ`)

	return names.length - same
}

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: {
		out: { type: 'string' },
		threshold: { type: 'string', default: '1' },
	},
})

const [before, after, ...extra] = positionals

if (!before || !after || extra.length > 0) {
	throw new Error('docs:compare: give `<before dir> <after dir>`.')
}

const threshold = Number(values.threshold)

if (!Number.isInteger(threshold) || threshold < 0 || threshold > 255) {
	throw new Error(
		`docs:compare: \`--threshold\` takes an integer from 0 to 255, not \`${values.threshold}\`.`,
	)
}

const differ = await compare(
	path.resolve(before),
	path.resolve(after),
	threshold,
	values.out && path.resolve(values.out),
)

if (differ > 0) process.exitCode = 1
