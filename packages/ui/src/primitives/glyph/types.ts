import type { CSSProperties, ReactElement } from 'react'

/**
 * The name of an icon that ui draws: the own name of its Lucide icon, such as
 * `X` or `ChevronRight`. A test checks that the list holds each Lucide icon
 * that ui imports, and no other name.
 */
export type GlyphIconName =
	| 'ArrowDown'
	| 'ArrowDownToLine'
	| 'ArrowDownWideNarrow'
	| 'ArrowLeft'
	| 'ArrowLeftToLine'
	| 'ArrowRightToLine'
	| 'ArrowUp'
	| 'ArrowUpDown'
	| 'ArrowUpToLine'
	| 'ArrowUpWideNarrow'
	| 'ArrowsFromAxisDashedHorizontal'
	| 'ArrowsFromAxisDashedVertical'
	| 'ArrowsToAxisDashedHorizontal'
	| 'ArrowsToAxisDashedVertical'
	| 'Ban'
	| 'Calendar'
	| 'Check'
	| 'ChevronDown'
	| 'ChevronLeft'
	| 'ChevronRight'
	| 'ChevronUp'
	| 'ChevronsDownUp'
	| 'ChevronsUpDown'
	| 'CircleCheckBig'
	| 'CircleX'
	| 'Clipboard'
	| 'Code'
	| 'Columns2'
	| 'Columns3'
	| 'Copy'
	| 'CopyPlus'
	| 'CornerDownLeft'
	| 'CornerLeftDown'
	| 'CornerRightDown'
	| 'CornerRightUp'
	| 'CreditCard'
	| 'Dot'
	| 'Download'
	| 'EllipsisVertical'
	| 'ExternalLink'
	| 'Eye'
	| 'EyeOff'
	| 'File'
	| 'FileExclamationPoint'
	| 'GitBranch'
	| 'GitCommitHorizontal'
	| 'GitPullRequest'
	| 'GripVertical'
	| 'Group'
	| 'Heading1'
	| 'Heading2'
	| 'Heading3'
	| 'Highlighter'
	| 'Image'
	| 'ImagePlus'
	| 'Info'
	| 'Italic'
	| 'LetterB'
	| 'Link'
	| 'List'
	| 'ListFilter'
	| 'ListFilterPlus'
	| 'ListOrdered'
	| 'ListTree'
	| 'Lock'
	| 'MapPin'
	| 'MapPinned'
	| 'Maximize'
	| 'Maximize2'
	| 'Menu'
	| 'Minus'
	| 'MoveHorizontal'
	| 'PanelLeft'
	| 'PanelLeftDashed'
	| 'Paperclip'
	| 'Pause'
	| 'Phone'
	| 'Pin'
	| 'PinOff'
	| 'Pipette'
	| 'Play'
	| 'Plus'
	| 'Printer'
	| 'RotateCcw'
	| 'RotateCw'
	| 'Route'
	| 'Scan'
	| 'ScanSearch'
	| 'Search'
	| 'SearchX'
	| 'Settings2'
	| 'SlidersHorizontal'
	| 'Square'
	| 'SquareCode'
	| 'Star'
	| 'StretchHorizontal'
	| 'Strikethrough'
	| 'Table2'
	| 'TextQuote'
	| 'Trash'
	| 'TriangleExclamationPoint'
	| 'Ungroup'
	| 'Upload'
	| 'X'
	| 'ZoomIn'
	| 'ZoomOut'

/**
 * The icons that an app gives in place of the Lucide defaults of ui, by the
 * Lucide name of each icon. Each value replaces its icon everywhere ui draws
 * it. An icon with no value keeps its Lucide default.
 *
 * Each value is an element, so that a server layout can give the map to a
 * client provider. The element gets the props of the glyph: `className`,
 * `style`, `data-*`, and ARIA attributes. It does not get the drawing props of
 * Lucide, such as `strokeWidth` and `size`. Its component must forward the
 * props that it gets to the `<svg>` that it renders, as the `icon` of `Icon`
 * must.
 *
 * A glyph with no name (no `aria-label`, `aria-labelledby`, or `role`) gives
 * the element `aria-hidden="true"`, as Lucide does for its own icons. An
 * element that forwards its props is then hidden as decoration.
 *
 * @example
 *   <UIProvider icons={{ X: <FontAwesomeIcon icon={faXmark} /> }}>
 */
export type GlyphIcons = Partial<
	Record<GlyphIconName, ReactElement<{ className?: string; style?: CSSProperties }>>
>
