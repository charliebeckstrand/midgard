import type { ComponentType } from 'react'
import { FRAME } from '../../../__tests__/helpers/example-frame.ts'
import { DocsPage } from '../../kit/page.tsx'
import type { Section } from '../../plugin/page-model.ts'

/**
 * A page of the docs with one example, `of`, as its route gives it
 * (`kit/page.tsx`). `section` replaces parts of its section, such as `controls`.
 */
export function ExamplePage({ of, ...section }: Partial<Section> & { of: ComponentType<never> }) {
	const { code, ...frame } = FRAME

	return (
		<DocsPage
			sections={[{ ...frame, ...section }]}
			modules={{ [frame.file]: of as ComponentType<Record<string, unknown>> }}
			code={code}
		/>
	)
}
