/**
 * Whether `platform` names an Apple platform, where the `$mod` key of a
 * shortcut is Command. Elsewhere it is Control. The test is the one of
 * tinykeys and ProseMirror, which bind the shortcuts. The default is the
 * platform of the reader. The `User-Agent` header of a request names the same
 * platforms, so a server can give it.
 *
 * @internal
 */
export function isApplePlatform(platform = navigator.platform): boolean {
	return /Mac|iPod|iPhone|iPad/.test(platform)
}
