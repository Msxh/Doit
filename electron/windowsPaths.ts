export function isWindowsReservedPathPart(value: string): boolean {
  const stem = value.split('.')[0]
  return /^(con|prn|aux|nul|clock\$|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])$/i.test(stem)
}
