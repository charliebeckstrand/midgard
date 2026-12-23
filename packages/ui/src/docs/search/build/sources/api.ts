import { toApiId } from '../../../kit/anchors.ts'
import type { SearchEntry } from '../../types.ts'
import type { SearchSource } from '../source.ts'

/**
 * The entry of each component of the API reference of the page, with the id
 * of its anchor (`kit/anchors.ts`) and the names of its props and events. A
 * prop has no entry of its own, so a common prop, such as `className`, does
 * not fill the results.
 */
export const apiSource: SearchSource = async ({ barrel, path, name }, { readApi }) => {
	if (barrel === undefined) return []

	return Object.values(await readApi(barrel)).map(
		(component): SearchEntry => ({
			kind: 'component',
			label: `<${component.name} />`,
			href: `${path}#${toApiId(component.name)}`,
			context: name,
			members: [...component.props, ...component.events].map((member) => member.name),
		}),
	)
}
