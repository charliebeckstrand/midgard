// @vitest-environment node

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { changedFiles } from './changed-files'

// Each case makes a git repository in a temporary folder, with one commit, and
// then changes the work tree.
describe('changedFiles', () => {
	let root: string

	let base: string

	const git = (...args: string[]) =>
		execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], {
			cwd: root,
			encoding: 'utf8',
		}).trim()

	const write = (file: string, text = 'export {}\n') => {
		mkdirSync(join(root, file, '..'), { recursive: true })

		writeFileSync(join(root, file), text)
	}

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), 'changed-files-'))

		git('init', '--quiet')

		write('.gitignore', 'ignored.ts\n')

		for (const file of ['src/edited.ts', 'src/kept.ts', 'src/deleted.ts', 'outside.ts']) write(file)

		git('add', '.')

		git('commit', '--quiet', '-m', 'base')

		base = git('rev-parse', 'HEAD')
	})

	afterEach(() => {
		rmSync(root, { recursive: true, force: true })
	})

	it('gives the edited files and the new files of the folder, with no deleted file', () => {
		write('src/edited.ts', 'export const edited = 1\n')

		write('src/new.ts')

		write('src/ignored.ts')

		write('outside.ts', 'export const outside = 1\n')

		rmSync(join(root, 'src/deleted.ts'))

		expect(changedFiles(base, join(root, 'src')).sort()).toEqual([
			join(root, 'src/edited.ts'),
			join(root, 'src/new.ts'),
		])
	})

	it('gives the files of the commits after the base', () => {
		write('src/edited.ts', 'export const edited = 1\n')

		git('commit', '--quiet', '-am', 'edit')

		expect(changedFiles(base, join(root, 'src'))).toEqual([join(root, 'src/edited.ts')])
	})

	it('gives no file when the work tree is the base', () => {
		expect(changedFiles(base, join(root, 'src'))).toEqual([])
	})
})
