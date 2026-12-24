/**
 * The place of a field in a list of the form values. `stops.1.day` is the field
 * `day` of the row at the index `1` of the list `stops`.
 *
 * @internal
 */
export type FormPath = { list: string; index: number; field: string }

const PATH = /^([^.]+)\.(\d+)\.(.+)$/

/**
 * Reads the name of a field as the path of a field in a row.
 *
 * @returns The path, or `undefined` for the name of a field that is not in a
 * row. A key of `values` is always such a name, also when it has the form of a
 * path. A path starts at a key of `values` that holds a list, or no value yet,
 * such as an optional list. The row itself can be absent.
 * @internal
 */
export function parseFormPath(
	values: Readonly<Record<string, unknown>>,
	name: string,
): FormPath | undefined {
	if (Object.hasOwn(values, name)) return undefined

	const [, list, index, field] = PATH.exec(name) ?? []

	if (!list || !field || !Object.hasOwn(values, list)) return undefined

	if (!Array.isArray(values[list] ?? [])) return undefined

	return { list, index: Number(index), field }
}

/** The name of the field `field` in the row at `index` of `list`. See {@link FormPath}. @internal */
export function formatFormPath({ list, index, field }: FormPath): string {
	return `${list}.${index}.${field}`
}

/** The rows of the list in `path`. A list with no value has no rows. @internal */
export function readRows(
	values: Readonly<Record<string, unknown>>,
	path: FormPath,
): readonly (Record<string, unknown> | undefined)[] {
	return (values[path.list] ?? []) as readonly (Record<string, unknown> | undefined)[]
}

/**
 * The value of the field `name`: a key of `values`, or the path of a field in a
 * row ({@link parseFormPath}). A field of an absent row gives `undefined`.
 *
 * @internal
 */
export function readField(values: Readonly<Record<string, unknown>>, name: string): unknown {
	const path = parseFormPath(values, name)

	return path ? readRows(values, path)[path.index]?.[path.field] : values[name]
}
