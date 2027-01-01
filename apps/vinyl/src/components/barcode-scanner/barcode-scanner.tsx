'use client'

import type { ReactNode, RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { cn } from 'ui/core'
import { Drawer, DrawerHeader, DrawerPanel, DrawerTitle } from 'ui/drawer'
import { Flex } from 'ui/structure/flex'
import type { ScanGate } from '../../utilities/scan-gate'
import { createScanGate } from '../../utilities/scan-gate'
import type { CameraState } from './use-camera'
import { useCamera } from './use-camera'

/** The wait between two reads of the picture, in milliseconds. It leaves a phone time to draw the picture. */
const READ_EVERY_MS = 100

/** What the scanner says under the frame, for each state of the camera. */
const HINTS: Record<CameraState, string> = {
	starting: '',
	live: 'Point the camera at the barcode',
	blocked: 'Allow the camera to scan',
	missing: 'No camera here',
	failed: "Couldn't start the scanner",
}

/** The corners of the frame that the barcode goes in. */
const CORNERS = [
	'top-0 left-0 rounded-tl-2xl border-t-4 border-l-4',
	'top-0 right-0 rounded-tr-2xl border-t-4 border-r-4',
	'bottom-0 left-0 rounded-bl-2xl border-b-4 border-l-4',
	'right-0 bottom-0 rounded-br-2xl border-r-4 border-b-4',
]

/**
 * Dark glass. The page shows through it, blurred, until the picture of the camera covers it.
 * The tint keeps the white text readable over a light page. The glass is opaque for a reader
 * who asks for less transparency, and under forced colors.
 */
const GLASS = [
	'backdrop-blur-lg dark:bg-black/70',
	'dark:[@media(prefers-reduced-transparency:reduce)]:bg-black',
	'dark:forced-colors:bg-[Canvas]',
]

/** Props for {@link Viewfinder}. */
type ViewfinderProps = Pick<BarcodeScannerProps, 'finding' | 'paused' | 'onScan'> & {
	/** Lets a barcode through once while the camera sees it. Each visit has its own. */
	gate: RefObject<ScanGate>
}

/** The picture of the camera, the frame for the barcode, and the hint under it. */
function Viewfinder({ finding, paused, onScan, gate }: ViewfinderProps) {
	const video = useRef<HTMLVideoElement>(null)

	const camera = useCamera(video)

	const [broken, setBroken] = useState(false)

	const state = broken ? 'failed' : camera

	const reading = state === 'live' && !finding && !paused

	useEffect(() => {
		if (!reading) return

		let ended = false

		const readFrames = async () => {
			// The decoder loads on the first scan, because most visits scan nothing.
			const { createBarcodeReader } = await import('./barcode-reader')

			const read = createBarcodeReader()

			while (!ended && video.current) {
				const seen = await read(video.current)

				if (ended) return

				const barcode = gate.current(seen)

				if (barcode !== null) onScan(barcode)

				await new Promise((resolve) => setTimeout(resolve, READ_EVERY_MS))
			}
		}

		readFrames().catch(() => {
			if (!ended) setBroken(true)
		})

		return () => {
			ended = true
		}
	}, [reading, gate, onScan])

	return (
		<>
			<video
				ref={video}
				muted
				playsInline
				aria-label="Camera"
				// The text stands alone when nothing reads the picture.
				className={cn('absolute inset-0 -z-10 size-full object-cover', broken && 'hidden')}
			/>

			<Flex direction="col" justify="center" align="center" gap="xl" className="grow px-6">
				{state === 'starting' || state === 'live' ? (
					// The shadow dims the picture outside the frame, so the text on it stays readable.
					<div className="relative aspect-video w-full max-w-80 rounded-2xl shadow-[0_0_0_100vmax] shadow-black/60">
						{CORNERS.map((corner) => (
							<span
								key={corner}
								aria-hidden="true"
								className={cn('absolute size-12 border-white', corner)}
							/>
						))}
					</div>
				) : null}

				<p role="status" className="relative min-h-6 text-center text-base/6 font-medium">
					{finding ? 'Finding the record' : HINTS[state]}
				</p>
			</Flex>
		</>
	)
}

/** Props for {@link BarcodeScanner}. */
export type BarcodeScannerProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** Whether the app looks for the record of the last scan. */
	finding: boolean
	/** Whether the record of a scan covers the scanner, so the camera reads nothing. */
	paused: boolean
	/** Fires with the digits of a barcode that comes into the view of the camera. */
	onScan: (barcode: string) => void
	/** What shows under the picture, such as the last record that a scan added. */
	children?: ReactNode
}

/** The scanner of a barcode, over the full screen. It is dark in both themes, as a camera is. */
export function BarcodeScanner({
	open,
	onOpenChange,
	children,
	...viewfinder
}: BarcodeScannerProps) {
	const gate = useRef(createScanGate())

	// The picture stays while the scanner slides out, and a reader can open it again
	// by then. Each visit has its own gate, so the sleeve in the view counts as new.
	useEffect(() => {
		if (open) gate.current = createScanGate()
	}, [open])

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerPanel height="full" footer={false} className={cn('dark isolate text-white', GLASS)}>
				{/* Over the shadow of the frame, which dims the picture and not the controls. */}
				<DrawerHeader closable className="relative z-10">
					<DrawerTitle>Scan</DrawerTitle>
				</DrawerHeader>

				<Viewfinder {...viewfinder} gate={gate} />

				{children}
			</DrawerPanel>
		</Drawer>
	)
}
