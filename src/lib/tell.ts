/** Hands a place to the phone's own share menu, or copies it where there is none. Says whether it was copied. */
export async function tell(name: string, url: string): Promise<'shared' | 'copied' | 'no'> {
  if (navigator.share) {
    try {
      await navigator.share({ title: name, text: name, url })
      return 'shared'
    } catch (e) {
      // Closing the menu is not a failure.
      if (e instanceof DOMException && e.name === 'AbortError') return 'shared'
    }
  }
  try {
    await navigator.clipboard.writeText(`${name}\n${url}`)
    return 'copied'
  } catch {
    return 'no'
  }
}
