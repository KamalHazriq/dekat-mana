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
    <nav aria-label="Pages" className="tabs absolute inset-x-0 bottom-0 z-20 flex items-start gap-2 border-t border-rule bg-bg pr-3">
      <div className="relative grid flex-1 grid-cols-3">
        <span aria-hidden="true" className="absolute -top-px left-0 h-[3px] w-1/3 px-5 motion-safe:transition-transform motion-safe:duration-200" style={{ transform: `translateX(${at * 100}%)` }}>
          <span className="block size-full rounded-b-full bg-ink" />
        </span>
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-current={t.value === tab ? 'page' : undefined}
            onClick={() => onTab(t.value)}
            className={`flex h-15 flex-col items-center justify-center gap-0.5 text-[min(0.875rem,17px)] leading-none active:opacity-60 [&_svg]:size-[min(1.5rem,28px)] ${t.value === tab ? 'font-extrabold text-ink' : 'font-bold text-muted'}`}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={onAdd} className="mt-1.5 flex h-12 items-center gap-1.5 rounded-ui bg-go pr-[min(1.125rem,20px)] pl-[min(0.875rem,16px)] text-[min(1.125rem,21px)] font-extrabold text-go-ink hover:brightness-[1.04] active:scale-[0.97] motion-safe:transition-transform">
        <Plus className="size-[min(1.25rem,22px)]" strokeWidth={3} aria-hidden="true" /> Add
      </button>
    </nav>
  )
}
