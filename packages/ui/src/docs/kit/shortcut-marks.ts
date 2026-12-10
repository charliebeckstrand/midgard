import { isApplePlatform } from '../../utilities/apple-platform.ts'

// The build cannot know the platform of the reader, so the markup of a
// `ShortcutHint` holds ⌘ and ⌃ in one box and shows ⌘. The headers of a
// request name the platform. Thus the docs server writes a class on the root
// element for a platform that is not Apple ({@link shortcutRootClasses}). A
// rule of `ShortcutHint` then shows ⌃ from the first paint. The markup does
// not change, so the hydration render matches it. After the hydration, the
// platform of the client decides.

/** A `Sec-CH-UA-Platform` value of an Apple platform. The value is a quoted string. */
const APPLE_HINT = /^"(macOS|iOS)"$/

/**
 * The class of the root element for the platform of a request:
 * `docs-mod-control` when the platform is not Apple. `platformHint` is the
 * `Sec-CH-UA-Platform` header, which Chromium sends. `userAgent` is the
 * `User-Agent` header, which each browser sends, and which names the platform
 * when there is no hint. With neither header, there is no class, and the first
 * paint shows ⌘. The docs server writes the class on `<html>`.
 */
export function shortcutRootClasses(userAgent = '', platformHint = ''): string[] {
	if (platformHint) return APPLE_HINT.test(platformHint) ? [] : ['docs-mod-control']

	return userAgent && !isApplePlatform(userAgent) ? ['docs-mod-control'] : []
}
