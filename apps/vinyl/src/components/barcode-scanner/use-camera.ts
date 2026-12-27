'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

/** The state of the camera: it starts, shows its picture, has no permission, does not exist, or does not start. */
export type CameraState = 'starting' | 'live' | 'blocked' | 'missing' | 'failed'

/** The states that an error of the browser names. Any other error is a camera that does not start, such as one in use. */
const ERROR_STATES: Record<string, CameraState> = {
	NotAllowedError: 'blocked',
	NotFoundError: 'missing',
}

/** The camera on the back of a phone, or the one of a computer, at a size that a barcode needs. */
const CAMERA: MediaStreamConstraints = {
	video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
}

/** Asks for the camera. A page with no secure address has no `mediaDevices`. */
async function openCamera(): Promise<MediaStream> {
	if (navigator.mediaDevices === undefined) {
		throw new DOMException('This page has no camera.', 'NotFoundError')
	}

	return navigator.mediaDevices.getUserMedia(CAMERA)
}

function stop(stream: MediaStream): void {
	for (const track of stream.getTracks()) track.stop()
}

/**
 * Shows the camera in a video from the mount of the component to its unmount.
 *
 * @returns The state of the camera.
 */
export function useCamera(video: RefObject<HTMLVideoElement | null>): CameraState {
	const [state, setState] = useState<CameraState>('starting')

	useEffect(() => {
		let ended = false

		let camera: MediaStream | undefined

		const start = async () => {
			const stream = await openCamera()

			// The reader closed the scanner before they answered the browser.
			if (ended || video.current === null) return stop(stream)

			camera = stream

			video.current.srcObject = stream

			await video.current.play()

			if (!ended) setState('live')
		}

		start().catch((error: unknown) => {
			if (ended) return

			setState((error instanceof DOMException && ERROR_STATES[error.name]) || 'failed')
		})

		return () => {
			ended = true

			if (camera) stop(camera)
		}
	}, [video])

	return state
}
