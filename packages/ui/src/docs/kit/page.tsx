import type { ComponentType } from 'react'
import { Fragment, useState } from 'react'
import { primeCodeBlock } from 'ui/code'
import type { LazyModule } from '../../utilities/lazy-module.ts'
import { createLazyModule } from '../../utilities/lazy-module.ts'
import type { BarrelApi } from '../plugin/api.ts'
import type { PageModel, Section } from '../plugin/page-model.ts'
import { ApiTable } from './api-table.tsx'
import { DemoControls, readStarts } from './example/demo-controls.tsx'
import type { Codes } from './example/example.tsx'
import { Frame } from './example/example.tsx'
import { ExampleIsland } from './example/example-island.tsx'
import { Playground } from './example/example-playground.tsx'
import { printCode } from './example/example-playground-code.ts'
import type { Edits } from './example/example-playground-fields.ts'
import { PARAMS } from './names.ts'
import { PageTabs } from './page-tabs.tsx'

/** The default export of each example module of a page, by its file. */
type Modules = { readonly [file: string]: ComponentType<Record<string, unknown>> }

/** What the route module of a page gives its page (`formatRoute` in `plugin/page-model.ts`). */
type PageProps = PageModel & {
	modules: Modules
	/** The code of each example, from {@link loadCode}. */
	code: LazyModule<Codes>
	/** The API data of the reference. A tab has none, because its page has it. */
	api?: BarrelApi
}

/**
 * The code module of a page, as a chunk that loads once. The markup from the
 * build goes in the cache of `CodeBlock`, so it paints in the first frame of
 * the block.
 */
export function loadCode(importer: () => Promise<{ default: Codes }>): LazyModule<Codes> {
	return createLazyModule(async () => {
		const { default: codes } = await importer()

		for (const { code, highlight } of Object.values(codes)) primeCodeBlock({ code, ...highlight })

		return codes
	})
}

/** The module of `file`. The docs plugin checks each file that a model names. */
function getModule(modules: Modules, file: string): Modules[string] {
	const module = modules[file]

	if (!module) throw new Error(`docs: the page has no module ${file}`)

	return module
}

/** An example in its frame, with the fields of a playground or the controls of a demo when it has them. */
function PageExample({
	section: { fields, edits: state, controls, wrap, ...frame },
	modules,
	code,
}: { section: Section } & Pick<PageProps, 'modules' | 'code'>) {
	const [values, setValues] = useState(() => readStarts(controls))

	const Example = getModule(modules, frame.file)

	const Wrap = wrap ? getModule(modules, wrap.file) : Fragment

	// The docs plugin gives a playground a parameter for the edits
	// (`plugin/playground-source.ts`).
	const renderInstance = (edits?: Edits) => (
		<Wrap {...wrap?.props}>
			<Example {...values} {...edits?.[PARAMS]} __edits={edits} />
		</Wrap>
	)

	if (fields) {
		return (
			<Playground {...frame} code={code} fields={fields}>
				{renderInstance}
			</Playground>
		)
	}

	return (
		<Frame
			{...frame}
			code={code}
			print={state && ((code) => printCode(code, state))}
			controls={
				controls && <DemoControls controls={controls} values={values} onChange={setValues} />
			}
		>
			{renderInstance(state)}
		</Frame>
	)
}

/**
 * The page of a route: its examples, each of which hydrates on its own
 * ({@link ExampleIsland}), and then its API reference.
 */
export function DocsPage({ sections, tabs, wrap, modules, code, api }: PageProps) {
	const Wrap = wrap === undefined ? Fragment : getModule(modules, wrap)

	const examples = (
		<Wrap>
			{sections.map((section) => (
				<ExampleIsland key={section.id}>
					<PageExample section={section} modules={modules} code={code} />
				</ExampleIsland>
			))}
		</Wrap>
	)

	return (
		<>
			{tabs ? <PageTabs tabs={tabs}>{examples}</PageTabs> : examples}
			{api && <ApiTable api={api} />}
		</>
	)
}
