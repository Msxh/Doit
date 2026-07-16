export function taskIdFromArguments(argumentsList: readonly string[]): string | null {
  for (const argument of argumentsList) {
    const match = argument.match(/^doit:\/\/task\/([A-Za-z0-9_-]{1,128})$/i)
    if (match) return match[1]
  }
  return null
}
