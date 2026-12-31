#!/usr/bin/env node
/** Check the form of the pull request body on stdin (rules.md §3.1). The reviewer checks the claims. */
import { readFileSync } from 'node:fs'

const lines = readFileSync(0, 'utf8')
	.split(/\r?\n/)
	.map((line) => line.trimEnd())
const start = lines.indexOf('## Review')
const order = ['Fixed', 'Rejected', 'Decided', 'Look again', 'Not verified']
const required = ['Fixed', 'Decided', 'Not verified']
const seen = new Set()

function report(message) {
	console.error(message)
	process.exitCode = 1
}

function checkItem(label, text, line) {
	const where = `line ${line} (${label})`
	if (
		/^None\.?$/.test(text) ||
		/<(finding|file|places searched[^>]*|area or risk|choice|option not taken|reason|check)>/.test(
			text,
		)
	) {
		report(`${where}: Give an item in place of the placeholder.`)
	} else if (label === 'Fixed') {
		if (!/^\S.* in `[^`\s]+`\. Reach: .*[^\s.]/.test(text)) {
			report(
				`${where}: Use "<finding> in \`<file>\`. Reach: <places searched or an area for a wider look>".`,
			)
		}
	} else if (label === 'Decided') {
		if (!/^\S.*, not \S.*, because .*[^\s.]/.test(text)) {
			report(`${where}: Use "<choice>, not <option not taken>, because <reason>".`)
		}
	} else if (!/^\S.*, because .*[^\s.]/.test(text)) {
		report(`${where}: Give the item, then ", because " and the reason.`)
	}
}

if (start === -1) {
	report('End the description with a ## Review section (review/rules.md §3.1).')
	process.exit(1)
}
if (!lines.slice(0, start).join('').trim()) report('Give the description before ## Review.')

let previous = -1
for (let index = start + 1; index < lines.length; index++) {
	const line = lines[index]
	if (!line) continue
	const part = /^- ([^:]+):(?: (\S.*))?$/.exec(line)
	if (!part || !order.includes(part[1])) {
		report(`line ${index + 1}: Expected a review part (review/rules.md §3.1).`)
		continue
	}
	const [, label, item] = part
	const position = order.indexOf(label)
	if (position <= previous) report(`line ${index + 1}: Duplicate or out of order: ${label}.`)
	previous = position
	seen.add(label)
	if (item) {
		if (lines[index + 1]?.startsWith('  - '))
			report(`line ${index + 1} (${label}): Do not mix inline and nested items.`)
		if (!required.includes(label) || !/^None\.?$/.test(item)) checkItem(label, item, index + 1)
		continue
	}
	const header = index
	while (lines[index + 1]?.startsWith('  - ')) {
		index++
		checkItem(label, lines[index].slice(4), index + 1)
	}
	if (index - header < 2)
		report(
			`line ${header + 1} (${label}): Put one item on this line or give at least two nested items.`,
		)
}

for (const label of required) {
	if (!seen.has(label)) report(`Missing part: ${label}.`)
}
