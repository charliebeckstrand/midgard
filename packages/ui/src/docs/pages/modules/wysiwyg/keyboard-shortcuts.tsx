import { Code } from 'ui/code'
import { Kbd } from 'ui/kbd'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'ui/table'
import { ShortcutHint } from '../../../kit/shortcut-hint.tsx'

const shortcuts = [
	{ label: 'Bold', markdown: '**text**', keyName: 'B' },
	{ label: 'Italic', markdown: '*text*', keyName: 'I' },
	{ label: 'Strikethrough', markdown: '~~text~~', keyName: '⇧X' },
	{ label: 'Code', markdown: '`text`', keyName: 'E' },
	{ label: 'Link', markdown: 'https://example.com', keyName: 'K' },
	{ label: 'Heading 1', markdown: '# ', keyName: '⌥1' },
	{ label: 'Heading 2', markdown: '## ', keyName: '⌥2' },
	{ label: 'Heading 3', markdown: '### ', keyName: '⌥3' },
	{ label: 'Text', markdown: null, keyName: '⌥0' },
	{ label: 'Bulleted list', markdown: '- ', keyName: '⇧8' },
	{ label: 'Numbered list', markdown: '1. ', keyName: '⇧7' },
	{ label: 'Nest a list item', markdown: null, keyName: ']' },
	{ label: 'Lift a list item', markdown: null, keyName: '[' },
	{ label: 'Quote', markdown: '> ', keyName: '⇧9' },
	{ label: 'Code block', markdown: '```', keyName: '⌥C' },
	{ label: 'Undo', markdown: null, keyName: 'Z' },
	{ label: 'Redo', markdown: null, keyName: '⇧Z' },
]

export default function KeyboardShortcuts() {
	// The Markdown makes the format as you type it. A mark takes its closing
	// characters, a block takes a space after its marker, and a link and a code
	// block take a space or Enter. A Backspace right after it takes it back.
	return (
		<Table>
			<TableHead>
				<TableRow>
					<TableHeader>Format</TableHeader>
					<TableHeader>Markdown</TableHeader>
					<TableHeader>Shortcut</TableHeader>
				</TableRow>
			</TableHead>
			<TableBody>
				{shortcuts.map((shortcut) => (
					<TableRow key={shortcut.label}>
						<TableCell className="whitespace-nowrap">{shortcut.label}</TableCell>
						<TableCell>{shortcut.markdown && <Code>{shortcut.markdown}</Code>}</TableCell>
						<TableCell>
							<Kbd>
								<ShortcutHint keyName={shortcut.keyName} />
							</Kbd>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}
