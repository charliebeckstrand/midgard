/**
 * Compares two directories of screenshots pixel by pixel, such as the
 * `docs:shoot` output of `main` and of a branch. The `inspect` skill
 * (`.claude/skills/inspect/SKILL.md`) tells how to use it.
 *
 * Chromium decodes the PNG files, compares the pixels, and encodes the image
 * of a difference, so the script needs no image library. For each file in the two directories, the script prints whether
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

/** The result of the compare of one pair in the page. */
type PairResult =
	| { sizes: [before: string, after: string] }
	| { pixels: number; box: string; image?: string }

/**
 * Decodes two PNG files and compares their pixels, in the page. Only the
 * result goes back to Node: the count of pixels that differ, their box, and,
 * with `image`, a PNG of the difference as base64. That PNG is the second
 * image, pale, with each pixel that differs in red.
 *
 * Node gets no pixels, because the pixels of a screenshot at `--scale 2` go
 * over the protocol of the browser as text of many megabytes.
 */
async function comparePixels({
	before,
	after,
	threshold,
	image,
}: {
	before: string
	after: string
	threshold: number
	image: boolean
}): Promise<PairResult> {
	const decode = async (png: string) => {
		const response = await fetch(`data:image/png;base64,${png}`)

		const bitmap = await createImageBitmap(await response.blob())

		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)

		const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D

		context.drawImage(bitmap, 0, 0)

		return context.getImageData(0, 0, bitmap.width, bitmap.height)
	}

	const [first, second] = await Promise.all([decode(before), decode(after)])

	if (first.width !== second.width || first.height !== second.height) {
		return {
			sizes: [`${first.width}x${first.height}`, `${second.width}x${second.height}`],
		}
	}

	const { width, height, data } = second

	const marked = new Uint8ClampedArray(data.length)

	let pixels = 0

	let [left, top, right, bottom] = [width, height, -1, -1]

	// Whether no channel of the pixel at `index` differs by more than `threshold`.
	const isSame = (index: number) => {
		for (let channel = 0; channel < 4; channel++) {
			if (Math.abs((first.data[index + channel] ?? 0) - (data[index + channel] ?? 0)) > threshold) {
				return false
			}
		}

		return true
	}

	for (let index = 0; index < data.length; index += 4) {
		if (isSame(index)) {
			for (let channel = 0; channel < 3; channel++) {
				marked[index + channel] = 255 - Math.ceil((255 - (data[index + channel] ?? 0)) / 4)
			}

			marked[index + 3] = 255

			continue
		}

		const x = (index / 4) % width

		const y = Math.floor(index / 4 / width)

		pixels++

		left = Math.min(left, x)
		top = Math.min(top, y)
		right = Math.max(right, x)
		bottom = Math.max(bottom, y)

		marked.set([255, 0, 0, 255], index)
	}

	const box = `x ${left} to ${right}, y ${top} to ${bottom}`

	if (pixels === 0 || !image) return { pixels, box }

	const canvas = new OffscreenCanvas(width, height)

	const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D

	context.putImageData(new ImageData(marked, width, height), 0, 0)

	const blob = await canvas.convertToBlob({ type: 'image/png' })

	const url = await new Promise<string>((resolve, reject) => {
		const reader = new FileReader()

		reader.onload = () => resolve(reader.result as string)

		reader.onerror = () => reject(reader.error)

		reader.readAsDataURL(blob)
	})

	return { pixels, box, image: url.slice(url.indexOf(',') + 1) }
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

	const [first, second] = await Promise.all([readFile(a, 'base64'), readFile(b, 'base64')])

	const result = await page.evaluate(comparePixels, {
		before: first,
		after: second,
		threshold,
		image: out !== undefined,
	})

	if ('sizes' in result) {
		console.log(`SIZE ${name}: ${result.sizes[0]} and ${result.sizes[1]}`)

		return false
	}

	if (result.pixels === 0) return true

	console.log(`DIFF ${name}: ${result.pixels} pixels, ${result.box}`)

	if (out && result.image) await writeFile(path.join(out, name), result.image, 'base64')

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
