/**
 * The hit area of a host of the `touch-target` utility, in a real browser.
 * The utility draws the area as the `::before` box of the host, centered on
 * the padding box of the host. A script cannot measure a pseudo-element, so
 * the helper reads its computed size and puts it on that center.
 */
export function hitArea(host: Element): DOMRect {
	const style = getComputedStyle(host, '::before')

	if (style.content === 'none') throw new Error('the host has no touch-target hit area')

	const width = Number.parseFloat(style.width)

	const height = Number.parseFloat(style.height)

	// The center of the padding box. The client sizes round to whole pixels, so
	// the helper reads the borders as fractions.
	const own = getComputedStyle(host)

	// The host is the containing block of the area only while it is positioned.
	if (own.position === 'static') throw new Error('the host is not positioned')

	const [start, end, top, bottom] = [
		own.borderLeftWidth,
		own.borderRightWidth,
		own.borderTopWidth,
		own.borderBottomWidth,
	].map(Number.parseFloat) as [number, number, number, number]

	const box = host.getBoundingClientRect()

	const x = box.left + start + (box.width - start - end) / 2

	const y = box.top + top + (box.height - top - bottom) / 2

	return new DOMRect(x - width / 2, y - height / 2, width, height)
}

/** Each host of a `touch-target` hit area in `root`. */
export function hitAreaHosts(root: ParentNode): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>('.touch-target')]
}
