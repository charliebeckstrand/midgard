import { describe, expect, it } from 'vitest'
import { markdownFiles, unwrappedFiles } from '../../../scripts/markdown/rewrap'
import { workspaceRoot } from './roots'

// Each sentence of the Markdown that the repository keeps starts a new line
// (CONVENTIONS.md §12.7). Two changes that edit different sentences then merge
// with no conflict, a diff shows the changed sentence, and a search hit is one
// sentence. `scripts/markdown/rewrap.ts` writes the form, so this test holds
// each file equal to the output of the script.

describe('sentence-line boundary', () => {
	it('each Markdown file puts each sentence on its own line (CONVENTIONS.md §12.7)', () => {
		expect(markdownFiles(workspaceRoot).length).toBeGreaterThan(10)

		expect(markdownFiles(workspaceRoot)).toContain('.claude/skills/review/rules.md')

		expect(
			unwrappedFiles(workspaceRoot),
			'these files hold more than one sentence on a line, or a sentence on more than one line. Run `pnpm --filter shared rewrap`',
		).toEqual([])
	})
})
