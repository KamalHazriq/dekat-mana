import { X } from 'lucide-react'
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

/** A form that slides up over everything. The browser's own dialog handles focus, Escape and screen readers. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="no-bar m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-sheet bg-bg sm:mx-auto sm:mb-auto sm:max-w-[30rem] sm:rounded-sheet"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-bg px-5 pt-4 pb-2">
        <h2 className="text-[1.5rem] leading-tight font-bold text-balance">{title}</h2>
        <RoundButton label="Close" onClick={() => ref.current?.close()} className="-mr-1.5 bg-panel">
          <X className="size-5" />
        </RoundButton>
      </div>
      <div className="px-5 pt-2 pb-safe">{children}</div>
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
  main: 'bg-brand text-brand-ink font-bold',
  plain: 'bg-panel text-ink font-semibold active:bg-press',
  quiet: 'text-brand font-semibold active:bg-panel',
}
const BASE = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-ui px-4 text-center active:scale-[0.985] motion-safe:transition-transform'

export function Button({
  look = 'plain', className = '', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOK }) {
  return <button type="button" {...props} className={`${BASE} disabled:opacity-45 ${LOOK[look]} ${className}`} />
}

export function LinkButton({ href, children, look = 'plain', className = '' }: { href: string; children: ReactNode; look?: keyof typeof LOOK; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${BASE} ${LOOK[look]} ${className}`}>
      {children}
    </a>
  )
}

export function Choice<T extends string>({
  label, value, options, onChange,
}: { label: string; value: T; options: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-ui bg-panel p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2 ${o.value === value ? 'bg-ink font-bold text-bg' : 'text-muted'}`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const field =
  'min-h-12 w-full rounded-ui border border-transparent bg-panel px-3.5 placeholder:text-muted focus:border-me focus:outline-none'
