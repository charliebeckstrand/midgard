import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, workspaceKey } from './roots'

// Date-text boundary (CONVENTIONS.md §3.10, §3.13).
//
// The text of a date comes from the date data of the JavaScript engine, and
// two engines can write different text for one format, such as Node on the
// server and Safari in the browser. Text that the server writes and the
// browser writes again in the hydration render can thus differ, and React then
// renders the tree again from the start. Before, Elections and Places each
// formatted dates on the server in their own way.
//
// So the apps, `auth`, and `shared` write no date text with `Intl` by hand, and
// no date text with the date methods of FormatJS (`useIntl`), which use `Intl`
// too. The server writes it with `formatDateText` in `ui/server`, and the
// browser with `DateTime` or `useDateFormat`, which wait for hydration.
// `date-text-boundary.test.ts` of ui holds the rule in the demos of the docs,
// and proves each spelling of the pattern.

/**
 * A date formatter of `Intl`, or a date method or a component that formats
 * with one. A date method can also come out of `useIntl` by name.
 */
const HAND_FORMAT =
	/\bIntl\.DateTimeFormat\s*\(|\.toLocale(?:Date|Time)String\s*\(|\.format(?:Date|Time|DateTimeRange)(?:ToParts)?\s*\(|<Formatted(?:Date|Time|DateTimeRange)\b|\{[^}]*\bformat(?:Date|Time|DateTimeRange)(?:ToParts)?\b[^}]*\}\s*=\s*useIntl\(/

describe('date-text boundary', () => {
	it('writes each date text through ui', () => {
		const files = sourceFiles(CONSUMER_ROOTS, workspaceKey)

		expect(files.size).toBeGreaterThan(0)

		const violations = [...files].filter(([, code]) => HAND_FORMAT.test(code)).map(([file]) => file)

		expect(
			violations,
			`files that format a date with Intl or FormatJS by hand (use \`formatDateText\` from \`ui/server\` on the server, or \`DateTime\` and \`useDateFormat\` in the browser):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
