import type { Page } from 'playwright'
import { devices } from 'playwright'
import type { TestContext } from 'vitest'
import { describe, it } from 'vitest'
import { launchChromium } from './helpers/chromium'
import { waitForIdleLoads } from './helpers/idle-loads'
import { loadBuildPage, openBuildTab, shardPaths } from './helpers/page-sweep'
import { settle } from './helpers/settle'

// The touch pitch rule (CONVENTIONS §3.10): on a coarse pointer, a finger
// that aims at a target does not reach another target. This file reads each
// prerendered page of the build in Chromium as an iPhone, which matches
// `(pointer: coarse)`. So each `TouchTarget` takes its coarse floor of 44 px.
//
// A target is a host that a reader can press, with the hit area of its
// `TouchTarget`. The file finds two defects:
//
// - An overlap: the hit areas of two targets overlap, so a tap in the overlap
//   goes to the target on top.
// - A crowded target: the hit area of a target is smaller than 44 px on an
//   axis, and a circle of 44 px at its center reaches another target, or the
//   circle of another small target. This is the spacing test of WCAG 2.5.8, at
//   the coarse floor.
//
// A sticky box, such as the cell of a pinned column, paints over the part of
// a target that scrolls under it, and takes the taps there. So that part is
// not a part of the target. The size of the target stays the size of its whole
// hit area, as for a target that its box scrolls in part out of view.
//
// A target in another target, or in the same label, is part of that target,
// not a neighbor. A target in a sentence, such as an inline link, is exempt,
// as in WCAG 2.5.8. axe reads the target size of a desktop
// (`accessibility.test.ts`), and this file reads the pitch of a phone.

/** The coarse floor of `TouchTarget` and of the touch pitch, in px. */
const FLOOR = 44

/**
 * The overlap in px on each axis above which two hit areas overlap. The
 * members of a `Group` share a border of 1 px, so a shared border is not an
 * overlap. WebKit measures that border a fraction of a pixel over 1 px, so the
 * margin keeps the result of the two engines the same.
 */
const SHARED_BORDER = 1.5

/** The time in ms in which no target of the page moves, before the read. */
const QUIET = 500

/** The longest wait for the layout to settle, in ms. */
const SETTLE_LIMIT = 10_000

/** The longest wait in ms for the loads that the page starts in idle time. */
const IDLE_LIMIT = 20_000

/**
 * The defects that a known defect of `ui` or of the docs causes, by finding.
 * A finding is `crowded <owner>/<target>` or `overlap <a> | <b>`. A target is
 * its `data-slot`, or its role or tag. Its owner is the `data-slot` of the
 * nearest ancestor that has one. The case fails when a finding of a page is
 * gone, so the page goes from the entry with the fix. Each comment names a
 * batch of the tap target work.
 */
const KNOWN: readonly { finding: string; paths: readonly string[]; reason: string }[] = [
	// Steppers and buttons in the end of a field.
	{
		finding: 'crowded suffix/icon-button',
		paths: [
			'/address-input',
			'/column-picker',
			'/copy-button',
			'/currency-input',
			'/date-picker',
			'/hold-button',
			'/modules/dashboard',
			'/modules/query',
			'/modules/wysiwyg',
			'/number-input',
			'/odometer',
			'/progress',
			'/progress/gauge',
			'/providers/glass',
			'/rating',
			'/shiny-text',
			'/signature-pad',
			'/slider',
			'/sparkline',
			'/textarea',
			'/tooltip',
		],
		reason:
			'The steppers of NumberInput are 28 px wide and touch. Most of these pages have one in an example. The clear and calendar buttons of a typed range are 26 px wide and touch.',
	},
	{
		finding: 'crowded textarea-actions/icon-button',
		paths: [
			'/modules/chat/conversation',
			'/modules/chat/prompt',
			'/modules/chat/scope',
			'/textarea',
		],
		reason: 'An icon button of a ChatPrompt or a Textarea is 38 px wide, against its text.',
	},
	{
		finding: 'overlap control-frame/chat-prompt | textarea-actions/button',
		paths: ['/modules/chat/prompt'],
		reason: 'The hit area of a text action, such as a scope, grows into the text of the prompt.',
	},
	{
		finding: 'overlap control-frame/chat-prompt | textarea-actions/icon-button',
		paths: ['/modules/chat/conversation', '/modules/chat/prompt', '/modules/chat/scope'],
		reason: 'The hit area of the send button grows into the text of the prompt.',
	},
	{
		finding: 'overlap control-frame/textarea | textarea-actions/icon-button',
		paths: ['/textarea'],
		reason: 'The hit area of an action grows into the text of the Textarea.',
	},
	{
		finding: 'overlap control-frame/color-hex-input | suffix/copy-button',
		paths: ['/color'],
		reason: 'The hit area of the copy button grows into the input.',
	},
	{
		finding: 'overlap control-frame/combobox-input | suffix/icon-button',
		paths: ['/address-input'],
		reason: 'The hit area of the clear button grows into the input.',
	},
	{
		finding: 'overlap control-frame/date-input | suffix/icon-button',
		paths: ['/date-input', '/date-picker'],
		reason:
			'The hit area of the clear button, or of the calendar button of a range, grows into the input.',
	},
	{
		finding: 'overlap control-frame/datepicker-button | suffix/icon-button',
		paths: ['/date-picker'],
		reason: 'The hit area of the clear button grows into the trigger.',
	},
	{
		finding: 'overlap control-frame/datepicker-input | suffix/icon-button',
		paths: ['/date-picker', '/modules/grid/editing'],
		reason: 'The hit area of the calendar button grows into the input.',
	},
	{
		finding: 'overlap control-frame/file-upload-field | suffix/icon-button',
		paths: ['/file-upload'],
		reason: 'The hit area of the browse button grows into the field.',
	},
	{
		finding: 'overlap control-frame/input | suffix/icon-button',
		paths: ['/input', '/tag-input'],
		reason: 'The hit area of a suffix button grows into the input.',
	},
	{
		finding: 'overlap file-upload-tile/file-upload-remove | file-upload-tile/lightbox-trigger',
		paths: ['/file-upload'],
		reason: 'The remove button of a photo is on the photo, whose press opens the viewer.',
	},
	{
		finding: 'overlap file-upload-tile/lightbox-trigger | menu/file-upload-grip',
		paths: ['/file-upload'],
		reason: 'The grip of a photo is on the photo, whose press opens the viewer.',
	},

	{
		finding: 'overlap control-frame/password-input | suffix/icon-button',
		paths: ['/modules/form', '/password-confirm', '/password-input', '/password-strength'],
		reason: 'The hit area of the reveal button grows into the input.',
	},
	{
		finding: 'overlap control-frame/search-input | suffix/icon-button',
		paths: ['/search-input'],
		reason: 'The hit area of the clear button grows into the input.',
	},
	{
		finding: 'overlap control-frame/input | flex/icon-button',
		paths: ['/fieldset'],
		reason: 'The hit area of the info button of the example grows into the input below it.',
	},
	// Controls in a label.
	{
		finding: 'overlap field/control | field/control',
		paths: ['/modules/form'],
		reason:
			'The hit areas of two controls of the form example overlap, because the rows are closer than 44 px.',
	},
	{
		finding: 'crowded table-cell/control',
		paths: ['/modules/grid/editing'],
		reason: 'The select checkbox of a row is 20 px, with no touch floor, and the rows touch.',
	},
	{
		finding: 'crowded table-header/control',
		paths: ['/modules/grid/editing'],
		reason:
			'The select all checkbox of the header is 20 px, with no touch floor, against the first row.',
	},
	{
		finding: 'crowded switch-choice-track/switch-choice-zone',
		paths: ['/switch'],
		reason: 'The two zones of a SwitchChoice track are 19 × 24 px, and they touch.',
	},
	{
		finding: 'crowded color-swatches/color-swatch',
		paths: ['/color'],
		reason: 'A color swatch is 25 px, and the swatches are closer than 44 px.',
	},
	{
		finding: 'crowded rating-star/rating-half',
		paths: ['/rating'],
		reason: 'A half of a star of Rating is 10 × 20 px, against the other half.',
	},
	// Chips and tags.
	{
		finding: 'crowded badge/icon-button',
		paths: ['/tag-input'],
		reason: 'The remove button of a tag is 38 × 35 px, against the input.',
	},
	{
		finding: 'crowded badge/query-chip-remove',
		paths: ['/modules/query'],
		reason: 'The remove button of a query chip is 39 × 38 px, beside the combinator.',
	},
	{
		finding: 'crowded query-chips/query-chips-combinator',
		paths: ['/modules/query'],
		reason: 'The combinator of the query chips is 41 × 38 px, beside a remove button.',
	},
	// Tabs and segments.
	{
		finding: 'crowded tab-list/tab',
		paths: ['/modules/query', '/segment'],
		reason: 'A tab of a Segment is 36 × 28 px, and the tabs touch.',
	},
	// Pagination.
	{
		finding: 'crowded pagination-list/pagination-page',
		paths: ['/pagination'],
		reason: 'A page button is 36 × 36 px, and the buttons touch.',
	},
	{
		finding: 'crowded pagination/pagination-next',
		paths: ['/modules/dashboard', '/modules/grid/pagination', '/pagination'],
		reason: 'The next button is 35 px wide, against the previous button.',
	},
	{
		finding: 'crowded pagination/pagination-previous',
		paths: ['/modules/dashboard', '/modules/grid/pagination', '/pagination'],
		reason: 'The previous button is 35 px wide, against the next button.',
	},
	// Breadcrumb.
	{
		finding: 'crowded breadcrumb-item/breadcrumb-link',
		paths: ['/breadcrumb'],
		reason:
			'A crumb that gave way shows only its `…` mark, which is 44 × 24 px. The marks are at one place, so the circle of each mark reaches the marks under it.',
	},
	{
		finding: 'overlap breadcrumb-item/breadcrumb-link | breadcrumb-item/breadcrumb-link',
		paths: ['/breadcrumb'],
		reason: 'The marks of the crumbs that gave way are at one place, and the last is on top.',
	},
	// Toolbars.
	{
		finding: 'crowded toolbar/button',
		paths: ['/modules/grid/toolbar'],
		reason: 'A toolbar button is 42 × 42 px, and the buttons touch.',
	},
	{
		finding: 'crowded toolbar/icon-button',
		paths: ['/icon-button', '/pdf-viewer', '/toolbar'],
		reason:
			'A bare icon button of a toolbar is 34 × 34 px, and a plain one is 42 × 42 px. The buttons touch.',
	},
	{
		finding: 'crowded toolbar-group/icon-button',
		paths: ['/pdf-viewer', '/toolbar'],
		reason: 'An icon button of a toolbar group is 41 × 42 px, and the buttons touch.',
	},
	{
		finding: 'crowded toolbar-group/pdf-viewer-magnifier-settings-trigger',
		paths: ['/pdf-viewer'],
		reason: 'The magnifier button of PdfViewer is 41 × 42 px, in a toolbar group.',
	},
	{
		finding: 'crowded popover/pdf-viewer-search-trigger',
		paths: ['/pdf-viewer'],
		reason: 'The search button of PdfViewer is 42 × 42 px, beside the zoom buttons.',
	},
	{
		finding: 'crowded menu/button',
		paths: ['/modules/grid/toolbar'],
		reason: 'A menu button is 42 × 42 px, beside a toolbar button.',
	},
	{
		finding: 'crowded menu/icon-button',
		paths: ['/sidebar'],
		reason: 'The menu button of a sidebar row is 26 × 28 px, beside the row.',
	},
	{
		finding: 'crowded control-frame/listbox-button',
		paths: ['/pdf-viewer'],
		reason: 'The page select of PdfViewer is 33 × 44 px with its frame, in the toolbar.',
	},
	// Rows of a list or a tree.
	{
		finding: 'crowded json-node/json-node-toggle',
		paths: ['/json-tree'],
		reason: 'A row of JsonTree is 20 px tall, and the rows touch.',
	},
	{
		finding: 'crowded json-group/json-node',
		paths: ['/json-tree'],
		reason: 'A leaf row of JsonTree is a treeitem 20 px tall, and the rows touch.',
	},
	{
		finding: 'crowded json-tree/json-node',
		paths: ['/json-tree'],
		reason: 'A leaf row of a JsonTree window is a treeitem 20 px tall, and the rows touch.',
	},
	{
		finding: 'crowded json-node/treeitem',
		paths: ['/json-tree'],
		reason: 'A branch row of JsonTree is a treeitem 20 px tall, and the rows touch.',
	},
	{
		finding: 'crowded nav-item/nav-item-inner',
		paths: ['/nav'],
		reason: 'A row of Nav is 42 px tall, and the rows touch.',
	},
	{
		finding: 'crowded sidebar-item/sidebar-item-inner',
		paths: ['/sidebar'],
		reason: 'A row of Sidebar is 42 px tall, and the rows touch.',
	},
	{
		finding: 'crowded flex/icon-button',
		paths: ['/sidebar'],
		reason: 'The new project button of the Sidebar example is 34 px tall, against a row.',
	},
	{
		finding: 'crowded chat-list-item/chat-list-item-select',
		paths: ['/modules/chat/list'],
		reason: 'The select area of a chat list row is 24 px tall, and the rows are closer than 44 px.',
	},
	{
		finding: 'crowded stepper-item/stepper-step',
		paths: ['/stepper'],
		reason: 'A step of the vertical Stepper is 18 px tall, and the steps are closer than 44 px.',
	},
	// Grid.
	{
		finding: 'overlap flex/icon-button | flex/icon-button',
		paths: ['/modules/grid/editing', '/providers/density'],
		reason: 'The hit areas of the edit and delete buttons of a row overlap.',
	},
	// Dashboard tiles.
	{
		finding: 'crowded card-header/dashboard-tile-expand',
		paths: ['/modules/dashboard'],
		reason: 'The expand button of a tile is 26 px wide, against the view data button.',
	},
	{
		finding: 'crowded chart-header-actions/chart-view-data',
		paths: ['/modules/dashboard'],
		reason: 'The view data button of a chart is 26 px wide, against the expand button.',
	},
	// PdfViewer.
	{
		finding: 'crowded pdf-viewer-highlights/button',
		paths: ['/pdf-viewer'],
		reason: 'A highlight of PdfViewer is 9 px tall, against the next highlight.',
	},
]

/** The device of the read: a phone with a coarse pointer. */
const { defaultBrowserType: _, ...PHONE } = devices['iPhone 13']

const PATHS = shardPaths()

const launch = launchChromium()

/**
 * Opens a tab as a phone, with reduced motion. A phone has no `EyeDropper`
 * API, but Chromium has it, so the tab removes it before the page loads.
 */
async function openTab(context: TestContext): Promise<Page> {
	const tab = await openBuildTab(launch, { ...PHONE, reducedMotion: 'reduce' }, context)

	await tab.addInitScript(() => {
		delete (window as { EyeDropper?: unknown }).EyeDropper
	})

	return tab
}

/** A finding and the targets that show it. */
type Finding = { finding: string; detail: string }

/**
 * Reads the targets of the main region of the page, and gives each overlap
 * and each crowded target. Give the function to `page.evaluate`.
 */
function readTargets({ floor, sharedBorder }: { floor: number; sharedBorder: number }): Finding[] {
	const selector = [
		'button',
		// A control in a label, such as `Checkbox` or `Switch`, has the label as
		// its target.
		'label:has(input:not([type=hidden]))',
		'a[href]',
		'input:not([type=hidden])',
		'select',
		'textarea',
		'summary',
		'[role=button]',
		'[role=option]',
		'[role=tab]',
		'[role=menuitem]',
		'[role=checkbox]',
		'[role=radio]',
		'[role=switch]',
		'[role=slider]',
		'[role=gridcell][tabindex]',
		'[role=treeitem]',
	].join(', ')

	const main = document.querySelector('main') ?? document.body

	const clips = (overflow: string) => overflow === 'hidden' || overflow === 'clip'

	const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll'

	// A box that is fully outside the box of an ancestor that clips it does not
	// show, and a finger cannot touch it. The search stops at a box that scrolls,
	// because the reader can scroll the target into view, also out of a clip
	// around the box.
	const isClipped = (box: DOMRect, element: Element) => {
		for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
			const { overflowX, overflowY } = getComputedStyle(ancestor)

			if (scrolls(overflowX) || scrolls(overflowY)) return false

			const clipsX = clips(overflowX)

			const clipsY = clips(overflowY)

			if (!clipsX && !clipsY) continue

			const clip = ancestor.getBoundingClientRect()

			if (clipsX && (box.right <= clip.left || box.left >= clip.right)) return true

			if (clipsY && (box.bottom <= clip.top || box.top >= clip.bottom)) return true
		}

		return false
	}

	// The part of a target that a finger can touch. A clipped target, such as a
	// crumb that gave way in a collapsed Breadcrumb, can show a part of it
	// outside the clip, such as the `…` mark of the crumb. The part is the
	// bounds of the boxes in it that show. A target that shows no part has
	// none.
	const touchArea = (element: Element) => {
		const box = element.getBoundingClientRect()

		if (!isClipped(box, element)) return box

		const shown = [...element.querySelectorAll('*')]
			.map((part) => ({ part, rect: part.getBoundingClientRect() }))
			.filter(({ part, rect }) => rect.width * rect.height > 1 && !isClipped(rect, part))
			.map(({ rect }) => rect)

		if (shown.length === 0) return undefined

		const left = Math.min(...shown.map((rect) => rect.left))

		const top = Math.min(...shown.map((rect) => rect.top))

		return new DOMRect(
			left,
			top,
			Math.max(...shown.map((rect) => rect.right)) - left,
			Math.max(...shown.map((rect) => rect.bottom)) - top,
		)
	}

	// The nearest ancestor of an element that scrolls, or null.
	const nearestScroller = (element: Element) => {
		for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
			const { overflowX, overflowY } = getComputedStyle(ancestor)

			if (scrolls(overflowX) || scrolls(overflowY)) return ancestor
		}

		return null
	}

	// Whether a box, such as a hit area, shows in the box of the element that
	// scrolls it.
	const inView = (box: DOMRect, scroller: Element) => {
		const view = scroller.getBoundingClientRect()

		return (
			box.right > view.left &&
			box.left < view.right &&
			box.bottom > view.top &&
			box.top < view.bottom
		)
	}

	const zIndex = (element: Element) => Number.parseInt(getComputedStyle(element).zIndex, 10) || 0

	// The z-index of the nearest sticky box of an element, or -1 when it has
	// none.
	const stickyLayer = (element: Element) => {
		for (let node: Element | null = element; node; node = node.parentElement) {
			if (getComputedStyle(node).position === 'sticky') return zIndex(node)
		}

		return -1
	}

	// The sticky boxes of each element that scrolls.
	const stickyBoxes = new Map<Element, Element[]>()

	const stickyIn = (scroller: Element) => {
		let boxes = stickyBoxes.get(scroller)

		if (!boxes) {
			boxes = [...scroller.querySelectorAll('*')].filter(
				(node) => getComputedStyle(node).position === 'sticky',
			)

			stickyBoxes.set(scroller, boxes)
		}

		return boxes
	}

	type Box = { left: number; top: number; right: number; bottom: number }

	// The part of a hit area that no sticky box of its scroller paints over. A
	// sticky box paints over the area when the box does not hold the target and
	// its z-index is above the z-index of the sticky box of the target. The cut
	// removes a cover that holds an end of the area on one axis and crosses the
	// full area on the other axis.
	const uncovered = (box: Box, element: Element, scroller: Element | null): Box => {
		if (!scroller) return box

		const layer = stickyLayer(element)

		const part = { ...box }

		for (const cover of stickyIn(scroller)) {
			if (cover.contains(element) || zIndex(cover) <= layer) continue

			const c = cover.getBoundingClientRect()

			if (c.top <= part.top && c.bottom >= part.bottom) {
				if (c.left <= part.left && c.right > part.left) part.left = Math.min(c.right, part.right)

				if (c.right >= part.right && c.left < part.right) part.right = Math.max(c.left, part.left)
			}

			if (c.left <= part.left && c.right >= part.right) {
				if (c.top <= part.top && c.bottom > part.top) part.top = Math.min(c.bottom, part.bottom)

				if (c.bottom >= part.bottom && c.top < part.bottom) part.bottom = Math.max(c.top, part.top)
			}
		}

		return part
	}

	const isTarget = (element: Element) => {
		if (element.closest('[inert], [aria-hidden=true]')) return false

		// The label of an input in a label is its target.
		if (element.matches('input') && element.closest('label')) return false

		const style = getComputedStyle(element)

		if (style.visibility === 'hidden' || style.pointerEvents === 'none') return false

		// A target in a sentence is exempt (WCAG 2.5.8): an inline link, or an
		// inline element with a role, such as a chat citation. A `<button>` is an
		// atomic inline box even when its display reads `inline`, so it is not exempt.
		if (style.display === 'inline' && !element.matches('button')) return false

		const box = element.getBoundingClientRect()

		// A visually hidden control, such as the input of a file field, has a
		// box of 1 px. Its visible control is another target.
		if (box.width * box.height <= 1) return false

		return touchArea(element) !== undefined
	}

	const candidates = [...main.querySelectorAll(selector)].filter(isTarget).map((element) => {
		let { left, top, right, bottom } = touchArea(element) ?? element.getBoundingClientRect()

		// The hit area of the target, and not of a target in it. A clipped target
		// has the part that shows, so its hit area does not reach under the clip.
		const clipped = isClipped(element.getBoundingClientRect(), element)

		const area = clipped
			? undefined
			: [...element.querySelectorAll('[data-slot=touch-target]')].find(
					(span) => span.parentElement?.closest(selector) === element,
				)

		if (area) {
			const box = area.getBoundingClientRect()

			left = Math.min(left, box.left)

			top = Math.min(top, box.top)

			right = Math.max(right, box.right)

			bottom = Math.max(bottom, box.bottom)
		}

		const name =
			element.getAttribute('data-slot') ??
			element.getAttribute('role') ??
			element.tagName.toLowerCase()

		const owner = element.parentElement?.closest('[data-slot]')?.getAttribute('data-slot') ?? ''

		const label = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim()

		const scroller = nearestScroller(element)

		const whole = { left, top, right, bottom }

		return {
			element,
			whole,
			box: uncovered(whole, element, scroller),
			scroller,
			hidden:
				scroller !== null && !inView(new DOMRect(left, top, right - left, bottom - top), scroller),
			id: `${owner}/${name}`,
			label: label.slice(0, 32),
		}
	})

	// A target that sticky boxes cover in whole is not under a finger.
	const targets = candidates.filter(
		({ box }) => box.right - box.left > 1 && box.bottom - box.top > 1,
	)

	type Target = (typeof targets)[number]

	const related = (a: Target, b: Target) => {
		if (a.element.contains(b.element) || b.element.contains(a.element)) return true

		// A target that its box scrolls out of view is not under a finger with a
		// target outside that box. When the reader scrolls it into view, each
		// target outside the box stays where it is. Two targets in one box that
		// scrolls move together, so the case still compares them.
		if ((a.hidden || b.hidden) && a.scroller !== b.scroller) return true

		const label = a.element.closest('label')

		return label !== null && label === b.element.closest('label')
	}

	const overlaps = (a: Target['box'], b: Target['box']) =>
		Math.min(a.right, b.right) - Math.max(a.left, b.left) > sharedBorder &&
		Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > sharedBorder

	const distance = (x: number, y: number, box: Target['box']) =>
		Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom))

	const size = ({ whole }: Target) => ({
		width: whole.right - whole.left,
		height: whole.bottom - whole.top,
	})

	const isSmall = (target: Target) => {
		const { width, height } = size(target)

		return width < floor - 0.5 || height < floor - 0.5
	}

	const center = ({ box }: Target) => ({
		x: (box.left + box.right) / 2,
		y: (box.top + box.bottom) / 2,
	})

	const findings: Finding[] = []

	for (const [index, a] of targets.entries()) {
		const { width, height } = size(a)

		const small = isSmall(a)

		const { x, y } = center(a)

		let crowd: Target | undefined

		for (const [other, b] of targets.entries()) {
			if (other === index || related(a, b)) continue

			if (other > index && overlaps(a.box, b.box)) {
				const [first, second] = [a, b].sort((p, q) => p.id.localeCompare(q.id))

				findings.push({
					finding: `overlap ${first?.id} | ${second?.id}`,
					detail: `"${first?.label}" and "${second?.label}"`,
				})
			}

			// The circle of `a` reaches the box of `b`, or the circle of a small `b`.
			const reaches =
				distance(x, y, b.box) < floor / 2 - 0.5 ||
				(isSmall(b) && Math.hypot(center(b).x - x, center(b).y - y) < floor - 0.5)

			if (small && !crowd && reaches) crowd = b
		}

		if (crowd) {
			findings.push({
				finding: `crowded ${a.id}`,
				detail: `"${a.label}" is ${Math.round(width)} × ${Math.round(height)} px, beside ${crowd.id} "${crowd.label}"`,
			})
		}
	}

	return findings
}

/**
 * Reads the findings of the page at `route` as a phone, after its idle-time
 * loads end and its layout settles.
 */
async function readPage(route: string, context: TestContext): Promise<Finding[]> {
	const tab = await openTab(context)

	await loadBuildPage(tab, route)

	await waitForIdleLoads(tab, { limit: IDLE_LIMIT })

	await tab.evaluate(settle, { quiet: QUIET, limit: SETTLE_LIMIT })

	return tab.evaluate(readTargets, { floor: FLOOR, sharedBorder: SHARED_BORDER })
}

// Each case opens its own tab, so the pages load side by side.
describe.concurrent('a prerendered page of the docs build, on a phone', () => {
	it.for(PATHS)(
		'%s keeps each target out of the reach of a finger on another',
		async (route, context) => {
			const { expect } = context

			const findings = await readPage(route, context)

			const known = KNOWN.filter((entry) => entry.paths.includes(route)).map(
				(entry) => entry.finding,
			)

			const found = [
				...new Set(
					findings
						.filter((item) => !known.includes(item.finding))
						.map((item) => `${item.finding}: ${item.detail}`),
				),
			]

			expect(found).toEqual([])

			const gone = known.filter((finding) => !findings.some((item) => item.finding === finding))

			expect(gone, 'these known findings are gone, so remove the page from their entries').toEqual(
				[],
			)
		},
	)
})
