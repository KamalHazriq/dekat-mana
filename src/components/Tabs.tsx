import { BookOpenCheck, ChartSpline, Flame, MapPin, Plus } from 'lucide-react'
import type { ReactNode } from 'react'

export type Tab = 'near' | 'new' | 'insights' | 'been'
const TABS: { value: Tab; label: string; icon: ReactNode }[] = [
  { value: 'near', label: 'Nearby', icon: <MapPin /> },
  { value: 'new', label: 'Discover', icon: <Flame /> },
  { value: 'insights', label: 'Insights', icon: <ChartSpline /> },
  { value: 'been', label: 'Been', icon: <BookOpenCheck /> },
]

/**
 * The four pages, where a thumb reaches, with Add always in the same corner. Its letters stop growing where they would run into
 * each other. A narrow phone has no room for the word Add beside four pages, so there it is the plus alone.
 */
export function Tabs({ tab, onTab, onAdd }: { tab: Tab; onTab: (t: Tab) => void; onAdd: () => void }) {
  const at = TABS.findIndex((t) => t.value === tab)
  return (
    <nav aria-label="Pages" className="tabs floats absolute inset-x-[min(0.625rem,10px)] z-20 flex items-center gap-1 rounded-full pr-[min(0.5rem,8px)] pl-[min(0.375rem,6px)]">
      <div className="relative grid min-w-0 flex-1 grid-cols-4">
        {/* Slides to the page that is open. */}
        <span aria-hidden="true" className="tab-on absolute inset-y-0 left-0 w-1/4 rounded-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.3,1.2,0.4,1)]" style={{ transform: `translateX(${at * 100}%)` }} />
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-current={t.value === tab ? 'page' : undefined}
            onClick={() => onTab(t.value)}
            className={`relative flex h-[min(3.25rem,64px)] min-w-0 flex-col items-center justify-center gap-0.5 text-[min(0.875rem,15px)] leading-none active:opacity-60 [&_svg]:size-[min(1.5rem,26px)] ${t.value === tab ? 'font-extrabold text-key' : 'font-bold text-muted'}`}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={onAdd} aria-label="Add" className="flex h-[min(3rem,56px)] min-w-[min(3rem,56px)] shrink-0 items-center justify-center gap-1.5 rounded-full bg-go text-[min(1.125rem,21px)] font-extrabold text-go-ink hover:brightness-[1.04] active:scale-[0.97] motion-safe:transition-transform min-[430px]:pr-[min(1.125rem,20px)] min-[430px]:pl-[min(0.875rem,16px)]">
        <Plus className="size-[min(1.5rem,28px)] min-[430px]:size-[min(1.25rem,22px)]" strokeWidth={3} aria-hidden="true" /> <span className="max-[429px]:hidden">Add</span>
      </button>
    </nav>
  )
}
