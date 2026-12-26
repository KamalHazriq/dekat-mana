import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

/** A sheet that slides up from the bottom. The browser's own dialog handles focus, Escape and screen readers. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    const { overflow } = document.documentElement.style
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = overflow
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="on-page m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-sign bg-bg sm:mx-auto sm:mb-auto sm:max-w-[520px] sm:rounded-sign"
    >
      <div className="px-5 pt-5 pb-safe">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="pt-2 text-[1.625rem] leading-[1.15] font-semibold text-balance">{title}</h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Close"
            className="-mr-2 grid size-11 shrink-0 place-items-center rounded-ui text-muted active:bg-panel"
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

const LOOK = {
  go: 'bg-go text-go-ink font-semibold',
  plain: 'bg-panel text-ink',
  quiet: 'text-link',
}

export function Button({
  look = 'plain',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOK }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-ui px-4 pt-0.5 text-center active:opacity-70 disabled:opacity-45 ${LOOK[look]} ${className}`}
    />
  )
}

export function LinkButton({ href, children, look = 'plain' }: { href: string; children: ReactNode; look?: keyof typeof LOOK }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-ui px-4 pt-0.5 text-center active:opacity-70 ${LOOK[look]}`}
    >
      {children}
    </a>
  )
}

/** Points up at zero degrees. */
export function Arrow({ turn, className = 'size-7' }: { turn: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`arrow shrink-0 ${className}`} style={{ rotate: `${Math.round(turn)}deg` }} aria-hidden="true">
      <path d="M12 2 4.2 10.6h5V22h5.6V10.6h5z" fill="currentColor" />
    </svg>
  )
}

export function Choice<T extends string>({
  label, value, options, onChange,
}: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-ui bg-panel p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 flex-1 rounded-[5px] px-2 pt-0.5 ${o.value === value ? 'bg-sign font-semibold text-sign-ink' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const field =
  'min-h-12 w-full rounded-ui border border-rule bg-bg px-3 pt-0.5 placeholder:text-muted focus:border-link focus:outline-2 focus:outline-link'
