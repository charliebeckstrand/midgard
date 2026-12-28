import { answerCover } from '@/server/cover-route'

/** A small copy of a cover, which the browser keeps. Anyone can read one, because a shared collection shows it to a visitor. */
export function GET(
	_request: Request,
	{ params }: { params: Promise<{ kind: string; id: string; size: string }> },
) {
	return answerCover(params)
}
