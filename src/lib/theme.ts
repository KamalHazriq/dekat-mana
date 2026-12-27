import { useEffect, useLayoutEffect, useState } from 'react'
import { load, save } from './device'

export type Theme = 'auto' | 'light' | 'dark'
export type Colour = 'red' | 'blue' | 'green' | 'pink' | 'black'
export const COLOURS: { value: Colour; label: string }[] = [
  { value: 'red', label: 'Red' },
  { value: 'blue', label: 'Blue' },
  { value: 'green', label: 'Green' },
  { value: 'pink', label: 'Pink' },
  { value: 'black', label: 'Black' },
]

/** Follows a question the phone can answer, including when the answer changes with the app open. */
function useAsk(question: string): boolean {
  const [yes, setYes] = useState(() => matchMedia(question).matches)
  useEffect(() => {
    const q = matchMedia(question)
    const read = () => setYes(q.matches)
    read()
    q.addEventListener('change', read)
    return () => q.removeEventListener('change', read)
  }, [question])
  return yes
}

/** How the app looks on this phone. index.html sets the same before anything is drawn. */
export function useTheme() {
  const [choice, setChoice] = useState<Theme>(() => load('theme', 'auto'))
  const [saved, setColour] = useState<Colour>(() => load('colour', 'red'))
  const [glass, setGlass] = useState<boolean>(() => load('glass', true))
  const phoneDark = useAsk('(prefers-color-scheme: dark)')
  // Somebody who asked their phone for less see-through gets none, whatever is chosen here.
  const solid = useAsk('(prefers-reduced-transparency: reduce)')

  const colour = COLOURS.some((c) => c.value === saved) ? saved : 'red'
  const dark = choice === 'dark' || (choice === 'auto' && phoneDark)
  // Before the map draws, because it takes its colours from the page.
  useLayoutEffect(() => {
    save('theme', choice)
    save('colour', colour)
    save('glass', glass)
    const page = document.documentElement
    page.dataset.theme = dark ? 'dark' : 'light'
    page.dataset.colour = colour
    page.toggleAttribute('data-glass', glass && !solid)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(page).getPropertyValue('--c-page').trim())
  }, [choice, dark, colour, glass, solid])

  return { choice, setChoice, dark, colour, setColour, glass, setGlass, solid }
}
