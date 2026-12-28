import { ChevronDown, X } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useBack } from '../lib/layers'
import { dropSecondTap } from '../lib/taps'

/** A phone's keyboard lies over the page without telling it. This keeps the form, and its button, above it. */
function aboveKeyboard(el: HTMLElement) {
  const view = window.visualViewport
  if (!view) return
  // With large letters on a phone held sideways, a title and a button that stay put can leave less than six lines or so for the form.
  let cramped = false
  const fit = () => {
    const covered = Math.round(window.innerHeight - view.height - view.offsetTop)
    // Zooming in with two fingers also makes the view smaller, and is not a keyboard.
    const up = covered > 100 && view.scale < 1.05
    const rose = up && !el.hasAttribute('data-keyboard')
    el.toggleAttribute('data-keyboard', up)
    // Too little is left for a title and a button that stay put, so they scroll along with the form.
    el.toggleAttribute('data-tight', up ? view.height < 300 : cramped)
    el.style.setProperty('--keyboard', up ? `${covered}px` : '0px')
    // Only as it comes up. The view also moves while a finger scrolls the form, and that must not pull it back.
    if (rose && el.contains(document.activeElement)) document.activeElement?.scrollIntoView({ block: 'nearest' })
  }
  const measure = () => {
    const [head, foot] = ['.form-head', '.form-foot'].map((part) => el.querySelector<HTMLElement>(part)?.offsetHeight ?? 0)
    // Once cramped it stays so until the phone is turned. Its parts may change size a little when they scroll along, and it must not go to and fro.
    cramped = foot > 0 && (cramped || window.innerHeight * 0.94 - head - foot < 6 * parseFloat(getComputedStyle(document.documentElement).fontSize))
    fit()
  }
  const turned = () => {
    cramped = false
    measure()
  }
  measure()
  view.addEventListener('resize', turned)
  view.addEventListener('scroll', fit)
  // The button comes later in some forms, and its words change.
  const parts = new ResizeObserver(measure)
  const watch = () => el.querySelectorAll('.form-head, .form-foot').forEach((part) => parts.observe(part))
  watch()
  const changes = new MutationObserver(watch)
  changes.observe(el.querySelector('.sheet-in')!, { childList: true })
  return () => {
    parts.disconnect()
    changes.disconnect()
    view.removeEventListener('resize', turned)
    view.removeEventListener('scroll', fit)
  }
}

/** What someone would have to do again: words put in a field or taken out of it, a star, a photo, a choice that waits for Save. */
function unsaved(d: HTMLElement, before: Map<Element, string>, chose: boolean): boolean {
  if (chose) return true
  return [...d.querySelectorAll<HTMLInputElement>('input, textarea')].some((f) =>
    (f.matches('textarea') ? !f.readOnly : /^(text|url|tel|email|number|date)$/.test(f.type)) && f.value.trim() !== (before.get(f) ?? '').trim())
}

/**
 * Pulls a form down by its title and closes it. Only the title: a finger on the rest scrolls, as an iPhone expects, so the two can
 * never fight. With something unsaved in it the form gives a little and comes back, and only the cross closes it.
 */
function pullToClose(d: HTMLDialogElement, close: () => void) {
  const head = d.querySelector<HTMLElement>('.form-head')
  if (!head) return
  const before = new Map([...d.querySelectorAll<HTMLInputElement>('input, textarea')].map((f) => [f as Element, f.value]))
  let chose = false
  let going = false
  let pull: { id: number; y: number; x: number; held: boolean; stuck: boolean; far: number; trail: { at: number; y: number }[] } | null = null
  const move = (far: number) => d.style.setProperty('transform', `translateY(${far}px)`)
  const rest = () => {
    pull = null
    d.classList.add('settling')
    d.style.removeProperty('transform')
  }
  const down = (e: PointerEvent) => {
    // With the keyboard up the whole form may have to scroll by its title. On a wide screen it stands in the middle and there is nowhere to pull it to.
    if (pull || going || e.pointerType !== 'touch' || !e.isPrimary || d.hasAttribute('data-keyboard') || window.innerWidth >= 640 || (e.target as Element).closest('button')) return
    pull = { id: e.pointerId, y: e.clientY, x: e.clientX, held: false, stuck: unsaved(d, before, chose), far: 0, trail: [{ at: e.timeStamp, y: e.clientY }] }
  }
  const drag = (e: PointerEvent) => {
    if (!pull || e.pointerId !== pull.id) return
    const far = e.clientY - pull.y
    if (!pull.held) {
      if (Math.abs(far) < 8) return
      if (far < 0 || Math.abs(e.clientX - pull.x) > far) return void (pull = null)
      pull.held = true
      d.classList.remove('settling')
      head.setPointerCapture(e.pointerId)
    }
    pull.far = Math.max(0, far)
    pull.trail.push({ at: e.timeStamp, y: e.clientY })
    move(pull.stuck ? Math.min(28, pull.far * 0.2) : pull.far)
  }
  const up = (e: PointerEvent) => {
    if (!pull || e.pointerId !== pull.id) return
    const { held, stuck, far, trail } = pull
    if (!held) return void (pull = null)
    // Judged by its last moments, so a finger that stops and thinks again has not thrown it.
    const from = trail.findLast((t) => e.timeStamp - t.at >= 90) ?? trail[0]
    const speed = (e.clientY - from.y) / Math.max(1, Math.min(90, e.timeStamp - from.at))
    if (stuck || e.type === 'pointercancel' || !(far > Math.min(140, d.offsetHeight * 0.35) ? speed > -0.2 : far > 28 && speed > 0.5)) return rest()
    going = true
    pull = null
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return close()
    d.classList.add('settling')
    move(d.offsetHeight)
    setTimeout(close, 170)
  }
  const chosen = (e: Event) => {
    const t = e.target as HTMLElement
    // Without a Save at the foot a choice has already been kept.
    if (d.querySelector('.form-foot') && (e.type === 'change' ? t.matches('input[type=file], input[type=checkbox], input[type=radio]') : t.closest('.sheet-words [aria-pressed], .sheet-words [role=radio]'))) chose = true
  }
  head.addEventListener('pointerdown', down)
  head.addEventListener('pointermove', drag)
  head.addEventListener('pointerup', up)
  head.addEventListener('pointercancel', up)
  d.addEventListener('click', chosen)
  d.addEventListener('change', chosen)
}

/** Where the keys were before the first form opened. A form that turns into another one hands this on. */
let origin: Element | null = null
/**
 * A form that closes by its cross gives focus back by itself. One that is taken away after Save does not, and whoever uses keys
 * would start again at the top of the page. The button may be gone by then, and the place it was on is the next best.
 */
function giveBack() {
  setTimeout(() => {
    if (document.querySelector('dialog[open]')) return
    const to = origin
    origin = null
    if (document.activeElement !== document.body || !to) return
    const back = to.isConnected && !to.closest('[inert]') ? to : document.querySelector('.sheet-body article h2[tabindex]')
    if (back instanceof HTMLElement && !back.matches('input, textarea')) back.focus({ preventScroll: true })
  })
}

/** A form that slides up over everything. The browser's own dialog handles focus, Escape and screen readers. */
export function Sheet({ title, onClose, footer, tall = false, children }: { title: string; onClose: () => void; footer?: ReactNode; /** Holds a pile of cards, which may lean out of the sides. */ tall?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (document.activeElement && document.activeElement !== document.body && !document.activeElement.closest('dialog')) origin = document.activeElement
    if (!d.open) d.showModal()
    // Reading starts at the title. Without this the browser puts a ring around Close when nothing was tapped.
    if (document.activeElement?.getAttribute('aria-label') === 'Close') d.querySelector('h2')?.focus({ preventScroll: true })
    const rest = aboveKeyboard(d)
    pullToClose(d, () => d.close())
    return () => {
      rest?.()
      // What was behind it is under the finger now.
      dropSecondTap()
      giveBack()
    }
  }, [])
  useBack(true, () => ref.current?.close())
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className={`m-0 mt-auto max-h-[calc(94dvh-var(--keyboard,0px))] w-full max-w-none overflow-clip rounded-t-sheet sm:mx-auto sm:mb-auto sm:max-w-[30rem] sm:rounded-sheet ${tall ? 'sheet-cards' : ''}`}
    >
      <div className={`sheet-in flex max-h-[calc(94dvh-var(--keyboard,0px))] flex-col ${tall ? 'overflow-clip' : ''}`}>
        <div className="form-head relative flex shrink-0 items-center justify-between gap-4 px-5 pt-4 pb-2">
          <span aria-hidden="true" className="form-grip absolute top-1.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-current opacity-25 sm:hidden" />
          <h2 tabIndex={-1} className="form-title line-clamp-2 @max-[18rem]:line-clamp-3 text-[1.625rem] leading-tight font-extrabold text-balance outline-none">{title}</h2>
          <RoundButton label="Close" onClick={() => ref.current?.close()} className="-mr-1.5 size-[min(2.75rem,50px)]! bg-panel active:bg-press">
            <X className="size-[min(1.25rem,26px)]" />
          </RoundButton>
        </div>
        <div className={`sheet-words no-bar relative min-h-0 flex-1 overscroll-contain px-5 pt-2 ${tall ? 'overflow-x-hidden overflow-y-auto' : 'overflow-y-auto'} ${footer ? 'pb-5' : 'pb-safe'}`}>{children}</div>
        {footer && <div className="form-foot shrink-0 border-t border-rule px-5 pt-3 pb-safe">{footer}</div>}
      </div>
    </dialog>
  )
}

export function RoundButton({ label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className={`grid size-11 shrink-0 place-items-center rounded-full active:scale-95 motion-safe:transition-transform ${className}`}
    />
  )
}

const LOOK = {
  main: 'bg-go text-go-ink font-extrabold hover:brightness-[1.04] active:brightness-95',
  plain: 'bg-panel text-ink font-bold hover:bg-press active:bg-press',
  quiet: 'font-bold underline decoration-2 underline-offset-4 decoration-current/35 hover:decoration-current active:opacity-60',
}
const BASE = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-ui px-4 text-center [overflow-wrap:normal] [&>svg]:shrink-0 active:scale-[0.985] motion-safe:transition-transform'

export function Button({
  look = 'plain', className = '', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOK }) {
  return <button type="button" {...props} className={`${BASE} disabled:pointer-events-none disabled:bg-panel disabled:text-muted ${LOOK[look]} ${className}`} />
}

export function LinkButton({ href, children, look = 'plain', className = '', onClick }: { href: string; children: ReactNode; look?: keyof typeof LOOK; className?: string; onClick?: () => void }) {
  return (
    <a href={href} onClick={onClick} target="_blank" rel="noopener noreferrer" className={`${BASE} ${LOOK[look]} ${className}`}>
      {children}
    </a>
  )
}

/** One choice out of a few, drawn as words in a sentence. The phone's own menu does the choosing. */
export function Pill<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; /** Set under a heading of its own. */ group?: string }[]; onChange: (v: T) => void }) {
  const line = (o: { value: T; label: string }) => <option key={o.value} value={o.value}>{o.label}</option>
  const groups = [...new Set(options.flatMap((o) => (o.group ? [o.group] : [])))]
  return (
    <span className="relative inline-flex min-h-12 min-w-0 flex-1 basis-32 items-center justify-between gap-1.5 rounded-ui bg-panel pr-3 pl-4 max-[359px]:flex-auto max-[359px]:pr-2 max-[359px]:pl-3 font-bold hover:bg-press has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-me">
      <span className="line-clamp-2 min-w-0 py-1 leading-tight" aria-hidden="true">{options.find((o) => o.value === value)?.label}</span>
      <ChevronDown className="size-5 shrink-0 text-muted" strokeWidth={2.5} aria-hidden="true" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="absolute inset-0 size-full cursor-pointer appearance-none bg-bg text-ink opacity-0">
        {options.filter((o) => !o.group).map(line)}
        {groups.map((g) => <optgroup key={g} label={g}>{options.filter((o) => o.group === g).map(line)}</optgroup>)}
      </select>
    </span>
  )
}

export function Choice<T extends string>({
  label, value, options, onChange,
}: { label: string; value: T; options: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap rounded-ui bg-panel p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[12px] px-1 [overflow-wrap:normal] ${o.value === value ? 'bg-ink font-bold text-bg' : 'text-muted hover:text-ink'}`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Something that is on or off, with a line about what it does. */
export function Switch({ label, on, disabled = false, onChange, children }: { label: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  const id = useId()
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} aria-describedby={id} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-14 w-full items-center gap-4 rounded-ui bg-panel px-4 py-2.5 text-left hover:bg-press active:bg-press disabled:pointer-events-none">
      <span className="min-w-0 flex-1 leading-snug"><b>{label}</b><span id={id} className="block text-[0.9375rem] text-muted">{children}</span></span>
      <span aria-hidden="true" className={`flex h-7.5 w-12.5 shrink-0 items-center rounded-full p-[3px] ${on ? 'bg-ink' : 'bg-muted'} ${disabled ? 'opacity-50' : ''}`}>
        <span className={`size-6 rounded-full bg-bg motion-safe:transition-transform motion-safe:duration-200 ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block font-bold">{label}</label>
      {children}
      {hint}
    </div>
  )
}

export const field =
  'min-h-12 w-full rounded-ui border-2 border-rule bg-panel px-3 placeholder:text-muted focus:border-ink focus:outline-none disabled:opacity-60'

/** A heading inside a page: larger than the words under it, smaller than the page's own title. */
export const heading = 'text-[1.25rem] leading-tight font-extrabold'

/** The heading over a stretch of the list, with how many are in it. */
export function Band({ label, count }: { label: string; count: number }) {
  return (
    <h2 className={`band flex items-baseline justify-between px-5 pt-4 pb-0.5 ${heading}`}>
      {label} <span className="tnum text-[0.9375rem] font-normal text-muted">{count}</span>
    </h2>
  )
}
