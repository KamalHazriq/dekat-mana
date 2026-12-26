import { useEffect, useState } from 'react'
import { load, save } from './device'

export type Theme = 'auto' | 'light' | 'dark'

const BAR = { light: '#ffffff', dark: '#13231d' }

/** "Auto" follows the phone, including when it changes at sunset with the app open. */
export function useTheme() {
  const [choice, setChoice] = useState<Theme>(() => load('theme', 'auto'))
  const [phoneDark, setPhoneDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)

  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)')
    const read = () => setPhoneDark(q.matches)
    q.addEventListener('change', read)
    return () => q.removeEventListener('change', read)
  }, [])

  const dark = choice === 'dark' || (choice === 'auto' && phoneDark)
  useEffect(() => {
    save('theme', choice)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? BAR.dark : BAR.light)
  }, [choice, dark])

  return { choice, setChoice, dark }
}
