import { BookOpenCheck, Flame, MapPin, Plus } from 'lucide-react'
import type { ReactNode } from 'react'

export type Tab = 'near' | 'new' | 'been'
const TABS: { value: Tab; label: string; icon: ReactNode }[] = [
  { value: 'near', label: 'Nearby', icon: <MapPin /> },
  { value: 'new', label: 'Discover', icon: <Flame /> },
  { value: 'been', label: 'Been', icon: <BookOpenCheck /> },
]

/** The three pages, where a thumb reaches, with Add always in the same corner. Its letters stop growing where they would run into each other. */
export function Tabs({ tab, onTab, onAdd }: { tab: Tab; onTab: (t: Tab) => void; onAdd: () => void }) {
  const at = TABS.findIndex((t) => t.value === tab)
  return (
    <nav aria-label="Pages" className="tabs floats absolute inset-x-2.5 z-20 flex items-center gap-1.5 rounded-full pr-2 pl-1.5">
      <div className="relative grid flex-1 grid-cols-3">
        {/* Slides to the page that is open. */}
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-press motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.3,1.2,0.4,1)]" style={{ transform: `translateX(${at * 100}%)` }} />
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-current={t.value === tab ? 'page' : undefined}
            onClick={() => onTab(t.value)}
            className={`relative flex h-13 flex-col items-center justify-center gap-0.5 text-[min(0.875rem,17px)] leading-none active:opacity-60 [&_svg]:size-[min(1.5rem,28px)] ${t.value === tab ? 'font-extrabold text-key' : 'font-bold text-muted'}`}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={onAdd} className="flex h-12 items-center gap-1.5 rounded-full bg-go pr-[min(1.125rem,20px)] pl-[min(0.875rem,16px)] text-[min(1.125rem,21px)] font-extrabold text-go-ink hover:brightness-[1.04] active:scale-[0.97] motion-safe:transition-transform">
        <Plus className="size-[min(1.25rem,22px)]" strokeWidth={3} aria-hidden="true" /> Add
      </button>
    </nav>
  )
}
