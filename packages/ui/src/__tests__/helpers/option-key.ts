/**
 * The key at the end of an option id that an option part (`ComboboxOptions`,
 * `ListboxOptions`, `CommandPaletteItems`) makes: a prefix, a dash, and the
 * encoded key. Give keys with no dash. `null` for no id.
 */
export function optionKey(id: string | null | undefined): string | null {
	return id ? decodeURIComponent(id.slice(id.lastIndexOf('-') + 1)) : null
}

/** The option that an option part renders for `key`, else `null`. Give a key with no dash. */
export function optionByKey(key: string): HTMLElement | null {
	return document.querySelector<HTMLElement>(
		`[role="option"][id$="-${CSS.escape(encodeURIComponent(key))}"]`,
	)
}
