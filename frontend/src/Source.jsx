import { useEffect, useRef } from 'react'
import Icon from './Icons'

// Backend offsets count characters as Python does, so slice by code points.
export function locate(text, { quote, start, end }) {
  if (!text || !quote) return null
  const chars = Array.from(text)
  if (typeof start === 'number' && typeof end === 'number' && chars.slice(start, end).join('') === quote) {
    return [start, end]
  }
  const parts = text.split(quote)
  if (parts.length !== 2) return null // absent or repeated: never guess
  const from = Array.from(parts[0]).length
  return [from, from + Array.from(quote).length]
}

const STATUS_ICONS = {
  confirmed: 'check-circle',
  unclear: 'alert',
  missing: 'help',
}

export default function Source({ text, active, className = '' }) {
  const mark = useRef()
  useEffect(() => {
    mark.current?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const ev = active?.evidence || active
  const isReplySource = ev?.source === 'reply' && Boolean(ev?.source_text)
  const displayText = isReplySource ? ev.source_text : text

  const span = active && ev ? locate(displayText, ev) : null
  const chars = Array.from(displayText || '')
  const cut = (a, b) => chars.slice(a, b).join('')

  return (
    <section
      className={`overflow-hidden rounded-[20px] border bg-white ${className}`}
      style={{ borderColor: '#EACBD5', boxShadow: '0 4px 18px -10px rgba(153, 79, 126, 0.22)' }}
      aria-live="polite"
    >
      {/* Mauve header with organic light curve sweep */}
      <div
        className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden px-5 py-4 md:px-6"
        style={{ background: '#994F7E', color: '#FFFFFF' }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 360 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 opacity-25"
        >
          <path d="M90 100 C160 65, 220 15, 360 0 L360 100 Z" fill="#F7CFDB" />
        </svg>

        <div className="relative z-10 flex items-center gap-3.5">
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            style={{ background: '#F7CFDB', color: '#452343' }}
            aria-hidden="true"
          >
            <Icon name={isReplySource ? 'chat' : 'file'} size={18} />
          </span>
          <div>
            <h3 className="font-heading text-base font-bold leading-tight text-white md:text-lg">
              {isReplySource ? 'Client Clarification Reply' : 'Original Client Request'}
            </h3>
            <p className="text-xs text-white/85">
              {isReplySource ? 'Evidence matched from client reply' : 'Source message for quote checks'}
            </p>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {active && span ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
              style={{ background: '#F7CFDB', color: '#452343' }}
            >
              <span
                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white"
                style={{ background: '#994F7E' }}
                aria-hidden="true"
              >
                <Icon name={STATUS_ICONS[active.status] ?? 'check'} size={10} />
              </span>
              Verified · {active.status.charAt(0).toUpperCase() + active.status.slice(1)}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
              style={{ background: '#F7CFDB', color: '#452343' }}
            >
              Exact source
            </span>
          )}
        </div>
      </div>

      {/* Warm blush body matching page background */}
      <div className="px-5 py-5 md:px-7 md:py-6" style={{ background: '#FFF8F6' }}>
        <p className="client text-[15px] leading-[1.85] md:text-[16px]" style={{ color: '#452343' }}>
          {span ? (
            <>
              {cut(0, span[0])}
              <mark ref={mark} className={active.status}>
                {cut(...span)}
              </mark>
              {cut(span[1])}
            </>
          ) : (
            displayText
          )}
        </p>

        {!active && (
          <p className="mt-4 flex items-center gap-2 text-xs font-medium" style={{ color: '#705069' }}>
            <Icon name="info" size={14} />
            <span>Select any quote in the Requirements tab to highlight it here.</span>
          </p>
        )}

        {active && span && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold" style={{ color: '#12633B' }}>
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: '#16944F' }}
                aria-hidden="true"
              >
                <Icon name="check" size={12} />
              </span>
              <span>
                Exact match verified in {isReplySource ? 'client reply' : 'original request'} (characters {span[0]}–{span[1]})
              </span>
            </span>
          </div>
        )}

        {active && !span && (
          <div role="alert" className="status-conflict mt-4 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold">
            <Icon name="alert" size={14} className="mt-0.5" />
            <span>This quote could not be placed exactly, so nothing is highlighted.</span>
          </div>
        )}
      </div>
    </section>
  )
}
