import { useEffect, useRef, useState } from 'react'
import { analyze, sendClarify, checkScope, fetchDependencies, extractFile } from './api'
import { SAMPLE } from './mock'
import Source from './Source'
import DependencyGraph from './DependencyGraph'
import FeasibilityPanel from './FeasibilityPanel'
import Icon from './Icons'

const MAX = 12000
const GROUPS = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing' }
const TYPE_LABELS = {
  deliverable: 'Deliverable',
  feature: 'Feature',
  constraint: 'Constraint',
  date: 'Date',
  responsibility: 'Responsibility',
  decision: 'Decision',
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'new', label: 'New Analysis', icon: 'plus-circle' },
  { id: 'brief', label: 'My Briefs', icon: 'file' },
  { id: 'clarify', label: 'Clarification', icon: 'chat' },
  { id: 'scope', label: 'Scope Check', icon: 'shield-alert' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]

const formatTime = (d = new Date()) =>
  d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const priorityOf = (priority, index) => {
  const p = priority ?? (index <= 1 ? 1 : index === 2 ? 2 : 3)
  if (p === 1) return { label: 'High priority', cls: 'status-missing' }
  if (p === 2) return { label: 'Medium priority', cls: 'status-unclear' }
  return { label: 'Standard', cls: 'status-neutral' }
}

/* Decorative 3-stroke pink burst mark (matching reference image) */
function BurstMark({ className = '', flip = false }) {
  return (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox="0 0 36 36"
      fill="none"
      className={`pointer-events-none select-none shrink-0 ${flip ? '-scale-x-100' : ''} ${className}`}
    >
      <path d="M24 28 C19 25, 13 21, 9 18" stroke="#EFAFC2" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M28 19 C23 14, 18 10, 14 7" stroke="#F4C7D5" strokeWidth="3.8" strokeLinecap="round" />
      <path d="M31 11 C29 7, 27 4, 26 3" stroke="#EFAFC2" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}

/* Organic bottom wave inside each status card */
function CardWave({ back, front }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 72"
      preserveAspectRatio="none"
      className="pointer-events-none absolute bottom-0 left-0 h-[62%] w-full"
    >
      <path d="M0 72 L0 54 C95 72, 190 22, 285 16 C322 14, 344 20, 360 28 L360 72 Z" fill={back} opacity="0.55" />
      <path d="M0 72 L0 64 C115 70, 215 36, 305 26 C332 23, 348 28, 360 34 L360 72 Z" fill={front} opacity="0.72" />
    </svg>
  )
}

/* Bold circular / triangle status emblems matching reference image */
function StatusEmblem({ status }) {
  if (status === 'confirmed') {
    return (
      <span
        className="relative z-10 inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
        style={{ background: 'rgba(22, 148, 79, 0.16)' }}
        aria-hidden="true"
      >
        <span
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white shadow-sm"
          style={{ background: '#16944F' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
      </span>
    )
  }
  if (status === 'unclear') {
    return (
      <span
        className="relative z-10 inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
        style={{ background: 'rgba(228, 92, 14, 0.15)' }}
        aria-hidden="true"
      >
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
          <path d="M21.4 8.5 C22.5 6.5, 25.5 6.5, 26.6 8.5 L42.2 35.5 C43.3 37.5, 41.9 40, 39.6 40 L8.4 40 C6.1 40, 4.7 37.5, 5.8 35.5 Z" fill="#E45C0E" />
          <line x1="24" y1="18" x2="24" y2="28" stroke="#FFFFFF" strokeWidth="3.8" strokeLinecap="round" />
          <circle cx="24" cy="33.5" r="2.2" fill="#FFFFFF" />
        </svg>
      </span>
    )
  }
  return (
    <span
      className="relative z-10 inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
      style={{ background: 'rgba(220, 38, 38, 0.18)' }}
      aria-hidden="true"
    >
      <span
        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white shadow-sm"
        style={{ background: '#DC2626' }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.7-3 4.2" />
          <circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </span>
    </span>
  )
}

export default function App() {
  // Core BriefReady state (preserved intact in App.jsx)
  const [input, setInput] = useState('')
  const [data, setData] = useState(null) // { source, title, items, questions }
  const [analyzedAt, setAnalyzedAt] = useState('')
  const [active, setActive] = useState(null)
  const [reply, setReply] = useState('')
  const [changes, setChanges] = useState([])
  const [answeredIds, setAnsweredIds] = useState([])
  const [note, setNote] = useState(null) // { text, kind: 'success' | 'warning' | 'error' }
  const [busy, setBusy] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)

  // Session-only workspace records
  const [savedDrafts, setSavedDrafts] = useState([])
  const [replyLog, setReplyLog] = useState([])

  // Extra features: Dependency Graph, Scope Check & Change Impacts
  const [depData, setDepData] = useState(null)
  const [depBusy, setDepBusy] = useState(false)
  const [scopeInput, setScopeInput] = useState('')
  const [scopeResult, setScopeResult] = useState(null)
  const [scopeBusy, setScopeBusy] = useState(false)
  const [impacts, setImpacts] = useState([])

  // Navigation & UI state
  const [page, setPage] = useState('dashboard') // dashboard | new | results | brief | clarify | settings
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [resultsTab, setResultsTab] = useState('requirements') // requirements | source
  const [editingItemId, setEditingItemId] = useState(null)
  const [editingGoal, setEditingGoal] = useState(false)
  const [editingQuestionId, setEditingQuestionId] = useState(null)

  const headingRef = useRef(null)
  const fileInputRef = useRef(null)
  const navigated = useRef(false)

  useEffect(() => {
    if (navigated.current) {
      navigated.current = false
      headingRef.current?.focus({ preventScroll: false })
    }
  }, [page])

  function navigate(target) {
    setMobileNavOpen(false)
    if (target === page) return
    navigated.current = true
    setPage(target)
  }

  const valueOf = (i) => i.value ?? (i.status === 'confirmed' ? i.text : '')
  const tag = (i) => (i.edited ? ' (edited by you)' : i.fromReply ? " (from client's reply)" : '')
  const patch = (id, p) => setData((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }))

  const lines = (list) => list.map((i) => `- ${i.text}: ${valueOf(i) || 'To be confirmed'}${tag(i)}`).join('\n')
  const settled = (i) => Boolean(valueOf(i) && (i.status === 'confirmed' || i.edited || i.fromReply))
  const checklist = (d = data) => (d ? d.items.filter((i) => ['deliverable', 'feature'].includes(i.type) && settled(i)) : [])

  function briefText(d = data) {
    if (!d) return ''
    const cl = checklist(d)
    return `${d.title}\n\n${lines(d.items)}\n\nDeliverables checklist\n${cl.map((i) => `[${i.done ? 'x' : ' '}] ${valueOf(i)}`).join('\n')}`
  }

  function checklistText() {
    return checklist().map((i) => `[${i.done ? 'x' : ' '}] ${valueOf(i)}`).join('\n')
  }

  const formatQuestion = (q, n) => {
    const num = q.number ?? n + 1
    const opts = q.choices?.length
      ? q.choices.map((c) => `${c.label}) ${c.text}`).join('  ')
      : q.options?.length
        ? q.options.map((o, k) => `${'ABC'[k] ?? k + 1}) ${o}`).join('  ')
        : ''
    return `${num}. ${q.text}${opts ? ` ${opts}` : ''}`
  }

  const questionsText = () =>
    data
      ? `Please reply with the question number and choice letter (for example: 1B, 2C) or your short answer:\n\n${data.questions.map((q, n) => formatQuestion(q, n)).join('\n')}`
      : ''

  async function run(task) {
    setBusy(true); setNote(null)
    try { await task() } catch (e) { setNote({ text: e.message, kind: 'error' }) }
    setBusy(false)
  }

  function snapshotCounts(d) {
    return {
      confirmed: d.items.filter((i) => i.status === 'confirmed').length,
      unclear: d.items.filter((i) => i.status === 'unclear').length,
      missing: d.items.filter((i) => i.status === 'missing').length,
    }
  }

  function saveDraftSnapshot(d = data, label) {
    if (!d) return
    const entry = {
      id: `draft-${Date.now()}`,
      title: label || d.title,
      savedAt: formatTime(),
      text: briefText(d),
      counts: snapshotCounts(d),
    }
    setSavedDrafts((prev) => [entry, ...prev])
  }

  function onAnalyse() {
    if (!input.trim()) return setNote({ text: 'Paste a client request first.', kind: 'warning' })
    if (data && !confirmNew) { setConfirmNew(true); return }
    run(async () => {
      const result = await analyze(input)
      if (data) saveDraftSnapshot(data, `${data.title} (previous draft)`)
      setData(result)
      setAnalyzedAt(formatTime())
      setActive(null)
      setChanges([])
      setAnsweredIds([])
      setReply('')
      setReplyLog([])
      setConfirmNew(false)
      setStatusFilter('all')
      setResultsTab('requirements')
      setDepData(null)
      setScopeResult(null)
      setImpacts([])
      setEditingItemId(null)
      setEditingGoal(false)
      setEditingQuestionId(null)
      navigated.current = true
      setPage('results')
    })
  }

  function onReply() {
    if (!reply.trim()) return setNote({ text: "Paste the client's reply first.", kind: 'warning' })
    run(async () => {
      const res = await sendClarify({
        previous: data.raw,
        reply,
        items: data.items,
        questions: data.questions,
      })
      const updates = res.updates || []
      if (!updates.length) return setNote({ text: 'No answers were recognised. Type them into the brief by hand.', kind: 'warning' })

      const updatedReqs = res.analysis?.items || []
      const mapped = updates.map((u) => {
        const reqId = u.requirement_id
        const existing = data.items.find((x) => x.id === reqId)
        const nextItem = updatedReqs.find((x) => x.id === reqId)
        const q = data.questions.find((x) => x.id === u.question_id || x.itemId === reqId)
        const label = existing?.text || nextItem?.text || q?.text || 'Requirement'
        const oldVal = existing ? (valueOf(existing) || 'To be confirmed') : 'To be confirmed'

        const userEdited = Boolean(existing?.edited)
        const isUpdated = u.status === 'Updated'
        const isUnresolved = u.status === 'Unresolved'
        const held = u.status === 'Conflict' || (isUpdated && userEdited)

        const newVal = nextItem?.text && nextItem.text !== existing?.text ? nextItem.text : u.answer

        return {
          ...u,
          itemId: reqId,
          label,
          old: oldVal,
          value: newVal,
          held,
          unresolved: isUnresolved && !held,
          applied: isUpdated && !held,
          nextItem,
          why: u.status === 'Conflict' ? u.reason : userEdited ? 'You edited this field' : u.reason,
        }
      })

      setData((prev) => {
        const prevMap = new Map(prev.items.map((i) => [i.id, i]))
        let mergedItems
        if (updatedReqs.length) {
          mergedItems = updatedReqs.map((next) => {
            const old = prevMap.get(next.id)
            const upd = mapped.find((m) => m.itemId === next.id)
            if (old?.edited) return old // Protect manual user edits
            if (upd?.applied) {
              return {
                ...next,
                done: old?.done ?? false,
                fromReply: true,
                value: next.status === 'confirmed' ? next.text : (upd.answer || next.text),
              }
            }
            if (old) return { ...next, value: old.value, done: old.done, fromReply: old.fromReply }
            return next
          })
        } else {
          mergedItems = prev.items.map((i) => {
            const upd = mapped.find((m) => m.itemId === i.id && m.applied)
            return upd ? { ...i, value: upd.value, fromReply: true } : i
          })
        }

        return {
          ...prev,
          items: mergedItems,
          questions: res.analysis?.questions?.length ? res.analysis.questions : prev.questions,
          feasibility: res.analysis?.feasibility || prev.feasibility,
          raw: res.analysis?.raw || prev.raw,
          backendBrief: res.analysis?.backendBrief || prev.backendBrief,
        }
      })

      setChanges(mapped)
      setImpacts(res.impacts || [])
      const appliedIds = mapped.filter((c) => c.applied && c.itemId).map((c) => c.itemId)
      if (appliedIds.length) setAnsweredIds((prev) => [...new Set([...prev, ...appliedIds])])

      setReplyLog((prev) => [
        {
          id: `rep-${Date.now()}`,
          time: formatTime(),
          reply: reply.trim(),
          applied: mapped.filter((c) => c.applied).length,
          held: mapped.filter((c) => c.held).length,
        },
        ...prev,
      ])
    })
  }

  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); setNote({ text: `${what} copied.`, kind: 'success' }) }
    catch { setNote({ text: 'Copying is blocked in this browser. Select the text and copy it manually.', kind: 'error' }) }
  }

  function clearSession() {
    setInput('')
    setData(null)
    setAnalyzedAt('')
    setActive(null)
    setReply('')
    setChanges([])
    setAnsweredIds([])
    setSavedDrafts([])
    setReplyLog([])
    setDepData(null)
    setScopeInput('')
    setScopeResult(null)
    setImpacts([])
    setConfirmNew(false)
    setStatusFilter('all')
    setEditingItemId(null)
    setEditingGoal(false)
    setEditingQuestionId(null)
    setNote({ text: 'Workspace cleared.', kind: 'success' })
    navigate('dashboard')
  }

  async function onFileUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setNote(null)
    try {
      const res = await extractFile(file)
      setInput(res.text)
      setConfirmNew(false)
      setNote({ text: `Loaded text from ${res.filename}. Review it and click Analyse Request.`, kind: 'success' })
    } catch (err) {
      setNote({ text: err.message, kind: 'error' })
    }
    setBusy(false)
  }

  async function loadDependencies() {
    if (!data || depBusy) return
    setDepBusy(true)
    setNote(null)
    try {
      const res = await fetchDependencies({ analysis: data.raw, items: data.items })
      setDepData(res)
    } catch (e) {
      setNote({ text: e.message, kind: 'error' })
    }
    setDepBusy(false)
  }

  async function onScopeCheck() {
    if (!data) return setNote({ text: 'Analyse an original client request first.', kind: 'warning' })
    if (!scopeInput.trim()) return setNote({ text: "Paste the client's new request first.", kind: 'warning' })
    setScopeBusy(true)
    setNote(null)
    try {
      const res = await checkScope({ previous: data.raw, new_request: scopeInput })
      setScopeResult(res)
    } catch (e) {
      setNote({ text: e.message, kind: 'error' })
    }
    setScopeBusy(false)
  }

  const counts = data ? snapshotCounts(data) : { confirmed: 0, unclear: 0, missing: 0 }
  const checklistItems = checklist()
  const doneCount = checklistItems.filter((i) => i.done).length
  const visibleItems = data
    ? data.items.filter((i) => statusFilter === 'all' || i.status === statusFilter)
    : []
  const appliedChanges = changes.filter((c) => c.applied || (!c.held && !c.unresolved))
  const heldChanges = changes.filter((c) => c.held)
  const unresolvedQuestions = data
    ? data.questions.filter((q) => !answeredIds.includes(q.itemId))
    : []

  const activeNavId = page === 'results' ? 'new' : page
  const wordCount = input.trim() ? input.trim().split(/\s+/).length : 0

  const renderBriefCard = (title, description, items, emptyText) => (
    <section className="blush-card p-6">
      <div className="mb-4 flex items-baseline justify-between gap-2 border-b pb-3" style={{ borderColor: '#EACBD5' }}>
        <div>
          <h2 className="section-title text-lg">{title}</h2>
          {description && <p className="mt-0.5 text-xs" style={{ color: '#705069' }}>{description}</p>}
        </div>
        <span className="status-neutral rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border px-4 py-3 text-sm" style={{ background: '#FFF8F6', color: '#705069', borderColor: '#EACBD5' }}>
          {emptyText}
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((i) => {
            const val = valueOf(i)
            const isEditing = editingItemId === i.id
            return (
              <div
                key={i.id}
                className="rounded-xl border px-4 py-3.5"
                style={{
                  borderColor: i.status === 'missing' ? '#F5A3A3' : '#EACBD5',
                  borderLeft: i.status === 'missing' ? '4px solid #DC2626' : undefined,
                  background: isEditing ? '#FFF8F6' : i.status === 'missing' ? '#FEF2F2' : '#FFFFFF',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold" style={{ color: '#452343' }}>
                        {i.text}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold status-${i.status}`}>
                        {GROUPS[i.status]}
                      </span>
                      {i.edited && (
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: '#F7CFDB', color: '#452343' }}>
                          Edited by you
                        </span>
                      )}
                      {!i.edited && i.fromReply && (
                        <span className="status-confirmed rounded-full px-2 py-0.5 text-[11px] font-semibold">
                          From client&apos;s reply
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          className="blush-input flex-1"
                          placeholder="To be confirmed"
                          value={val}
                          autoFocus
                          onChange={(e) => patch(i.id, { value: e.target.value, edited: true })}
                        />
                        <button type="button" className="btn-success btn-sm" onClick={() => setEditingItemId(null)}>
                          <Icon name="check" size={14} />
                          <span>Done</span>
                        </button>
                      </div>
                    ) : (
                      <p
                        className="mt-1.5 text-sm font-medium"
                        style={{ color: val ? '#452343' : '#705069', fontStyle: val ? 'normal' : 'italic' }}
                      >
                        {val || 'To be confirmed'}
                      </p>
                    )}
                  </div>

                  {!isEditing && (
                    <button type="button" className="btn-ghost" onClick={() => setEditingItemId(i.id)}>
                      <Icon name="edit" size={14} />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )

  return (
    <div className="relative min-h-screen overflow-x-clip" style={{ background: '#FFF8F6', color: '#452343' }}>
      {/* Decorative flowing layered pink waves in TOP-RIGHT corner (behind content) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 220"
        className="pointer-events-none fixed right-0 top-0 z-0 h-[180px] w-[420px] opacity-80 sm:w-[540px]"
        preserveAspectRatio="none"
      >
        <path
          d="M170 0 C220 95, 320 110, 410 155 C485 192, 545 198, 600 185 L600 0 Z"
          fill="#FCE8EE"
        />
        <path
          d="M280 0 C315 65, 395 85, 470 115 C525 137, 568 135, 600 120 L600 0 Z"
          fill="#F7CFDB"
          opacity="0.7"
        />
      </svg>

      {/* Decorative layered pink waves in BOTTOM-LEFT corner (behind content) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 560 180"
        className="pointer-events-none fixed bottom-0 left-0 z-0 h-[130px] w-[340px] opacity-85 sm:w-[460px]"
        preserveAspectRatio="none"
      >
        <path
          d="M0 180 L0 35 C75 45, 130 95, 225 118 C315 140, 420 120, 560 180 Z"
          fill="#FCE8EE"
        />
        <path
          d="M0 180 L0 85 C70 95, 135 135, 240 152 C320 165, 395 162, 460 180 Z"
          fill="#F7CFDB"
          opacity="0.75"
        />
      </svg>

      {/* Clean Header */}
      <header className="site-header relative z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
          {/* Left: Rounded-square Mauve Logo + Bold Serif BriefReady */}
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-3 rounded-xl p-1 text-left"
          >
            <span
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{
                background: '#994F7E',
                boxShadow: '0 4px 12px -4px rgba(153, 79, 126, 0.5)',
              }}
            >
              <Icon name="brand" size={20} />
            </span>
            <span className="font-heading text-xl font-bold tracking-tight" style={{ color: '#452343' }}>
              BriefReady
            </span>
          </button>

          {/* Center Nav Links */}
          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const isActive = activeNavId === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className="nav-link"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                >
                  <span>{item.label}</span>
                  {item.id === 'clarify' && data && unresolvedQuestions.length > 0 && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
                      style={{ background: isActive ? '#994F7E' : '#F7CFDB', color: isActive ? '#FFFFFF' : '#452343' }}
                    >
                      {unresolvedQuestions.length}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right: mobile menu toggle */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              type="button"
              className="btn-ghost p-2"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileNavOpen((v) => !v)}
            >
              <Icon name={mobileNavOpen ? 'x' : 'menu'} size={22} />
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Nav */}
        {mobileNavOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t bg-white/95 px-4 py-3 backdrop-blur lg:hidden"
            style={{ borderColor: '#EACBD5' }}
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeNavId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="nav-link w-full justify-between"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon name={item.icon} size={17} />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'clarify' && data && unresolvedQuestions.length > 0 && (
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums" style={{ background: '#F7CFDB', color: '#452343' }}>
                        {unresolvedQuestions.length}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 md:px-8 md:py-9">
        {/* Persistent Status Banner */}
        {note && (() => {
          const isError = note.kind === 'error'
          const isWarning = note.kind === 'warning'
          const border = isError ? '#DC2626' : isWarning ? '#E45C0E' : '#16944F'
          const bg = isError ? '#FEF2F2' : isWarning ? '#FDDCC1' : '#FFFFFF'
          const fg = isError ? '#B91C1C' : isWarning ? '#A83A16' : '#12633B'
          return (
            <div
              role="status"
              className="blush-card-soft mb-6 flex items-center justify-between gap-3 border-l-4 px-4 py-3 text-sm"
              style={{ borderLeftColor: border, background: bg }}
            >
              <div className="flex items-center gap-2.5 font-semibold" style={{ color: fg }}>
                <Icon name={isError || isWarning ? 'alert' : 'check-circle'} size={17} />
                <span>{note.text}</span>
              </div>
              <button type="button" className="btn-ghost p-1" aria-label="Dismiss status message" onClick={() => setNote(null)}>
                <Icon name="x" size={16} />
              </button>
            </div>
          )
        })()}

        {/* ============ PAGE 1: DASHBOARD ============ */}
        {page === 'dashboard' && (
          <div key="page-dashboard" className="view-enter space-y-7">
            <section className="blush-card relative flex flex-col gap-5 overflow-hidden p-6 md:flex-row md:items-center md:justify-between md:p-8">
              <svg aria-hidden="true" viewBox="0 0 360 140" preserveAspectRatio="none" className="pointer-events-none absolute right-0 top-0 h-full w-1/2 opacity-55">
                <path d="M90 140 C170 95, 220 30, 360 0 L360 140 Z" fill="#FCE8EE" />
              </svg>
              <div className="relative z-10 max-w-2xl">
                <div className="flex items-center gap-2">
                  <BurstMark className="hidden h-7 w-7 sm:block" />
                  <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#994F7E' }}>
                    BriefReady Workspace
                  </p>
                </div>
                <h1 ref={headingRef} tabIndex={-1} className="page-title mt-1.5 text-3xl md:text-4xl">
                  Your Workspace
                </h1>
                <p className="mt-2 text-sm md:text-[15px]" style={{ color: '#705069' }}>
                  Turn vague client requests into verified requirements, editable briefs, and clear follow-up questions — backed by exact client quotes.
                </p>
              </div>
              <div className="relative z-10 flex flex-col items-end">
                <button type="button" className="btn-primary w-full md:w-auto" onClick={() => navigate('new')}>
                  <Icon name="plus" size={17} />
                  <span>New Analysis</span>
                </button>
              </div>
            </section>

            {/* 3 Status Cards matching reference identity */}
            <section aria-label="Workspace statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { label: 'CONFIRMED', sub: 'Verified requirement', value: counts.confirmed, status: 'confirmed', tile: 'status-tile-confirmed', waveA: '#A8E2B3', waveB: '#8FD59C' },
                { label: 'UNCLEAR', sub: 'Mentioned but needs clarification', value: counts.unclear, status: 'unclear', tile: 'status-tile-unclear', waveA: '#F8C094', waveB: '#F4A970' },
                { label: 'MISSING', sub: 'Not mentioned in the request', value: counts.missing, status: 'missing', tile: 'status-tile-missing', waveA: '#FCA5A5', waveB: '#F87171' },
              ].map((s) => (
                <div key={s.label} className={`${s.tile} relative flex items-center justify-between overflow-hidden rounded-[18px] p-5 md:p-6`}>
                  <CardWave back={s.waveA} front={s.waveB} />
                  <div className="relative z-10">
                    <p className="text-xs font-extrabold tracking-wider">{s.label}</p>
                    <p className="mt-1.5 text-4xl font-extrabold leading-none tabular-nums">{s.value}</p>
                    <p className="mt-2 max-w-[175px] text-xs font-medium leading-snug opacity-90">{s.sub}</p>
                  </div>
                  <StatusEmblem status={s.status} />
                </div>
              ))}
            </section>

            {/* Recent Projects Card */}
            <section className="blush-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4" style={{ borderColor: '#EACBD5' }}>
                <div>
                  <h2 className="section-title text-lg">Recent Projects</h2>
                  <p className="text-xs" style={{ color: '#705069' }}>
                    Analyses and saved drafts from this session ({savedDrafts.length} saved drafts).
                  </p>
                </div>
                {data && (
                  <button type="button" className="btn-outline btn-sm" onClick={() => navigate('results')}>
                    View Results
                  </button>
                )}
              </div>

              {!data && savedDrafts.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <span
                    className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                    style={{ background: '#994F7E' }}
                  >
                    <Icon name="file" size={24} />
                  </span>
                  <h3 className="font-heading text-lg font-bold" style={{ color: '#452343' }}>
                    No projects analysed yet
                  </h3>
                  <p className="mt-1.5 max-w-md text-sm" style={{ color: '#705069' }}>
                    Paste a client request to extract confirmed, unclear, and missing requirements with clickable quote proof.
                  </p>
                  <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setInput(SAMPLE)
                        navigate('new')
                      }}
                    >
                      <Icon name="spark" size={15} />
                      <span>Try Sample</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="border-b text-xs font-bold uppercase tracking-wide" style={{ borderColor: '#EACBD5', background: '#FCE8EE', color: '#452343' }}>
                      <tr>
                        <th className="px-6 py-3.5">Project Name</th>
                        <th className="px-6 py-3.5">Updated</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: '#EACBD5' }}>
                      {data && (
                        <tr className="project-row">
                          <td className="px-6 py-4">
                            <p className="font-bold" style={{ color: '#452343' }}>{data.title}</p>
                            <p className="text-xs" style={{ color: '#705069' }}>Active project</p>
                          </td>
                          <td className="px-6 py-4 text-xs font-medium tabular-nums" style={{ color: '#705069' }}>
                            Today, {analyzedAt}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              <span className="status-confirmed rounded-full px-2.5 py-0.5 text-[11px] font-bold">{counts.confirmed} Confirmed</span>
                              <span className="status-unclear rounded-full px-2.5 py-0.5 text-[11px] font-bold">{counts.unclear} Unclear</span>
                              <span className="status-missing rounded-full px-2.5 py-0.5 text-[11px] font-bold">{counts.missing} Missing</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button type="button" className="btn-outline btn-sm" onClick={() => navigate('brief')}>
                              Open Brief
                            </button>
                          </td>
                        </tr>
                      )}
                      {savedDrafts.map((d) => (
                        <tr key={d.id} className="project-row">
                          <td className="px-6 py-4">
                            <p className="font-semibold" style={{ color: '#452343' }}>{d.title}</p>
                            <p className="text-xs" style={{ color: '#705069' }}>Saved snapshot</p>
                          </td>
                          <td className="px-6 py-4 text-xs font-medium tabular-nums" style={{ color: '#705069' }}>
                            Today, {d.savedAt}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              <span className="status-confirmed rounded-full px-2.5 py-0.5 text-[11px] font-bold">{d.counts.confirmed} Confirmed</span>
                              <span className="status-unclear rounded-full px-2.5 py-0.5 text-[11px] font-bold">{d.counts.unclear} Unclear</span>
                              <span className="status-missing rounded-full px-2.5 py-0.5 text-[11px] font-bold">{d.counts.missing} Missing</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button type="button" className="btn-outline btn-sm" onClick={() => navigate('brief')}>
                              Open Brief
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ============ PAGE 2: NEW ANALYSIS ============ */}
        {page === 'new' && (
          <div key="page-new" className="view-enter mx-auto max-w-4xl space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#705069' }}>
                  <button type="button" className="hover:underline" onClick={() => navigate('dashboard')}>Dashboard</button>
                  <Icon name="chevron-right" size={13} />
                  <span style={{ color: '#452343' }}>New Analysis</span>
                </nav>
                <div className="relative inline-flex items-start gap-1">
                  <BurstMark className="absolute -left-9 -top-1 hidden sm:block" />
                  <h1 ref={headingRef} tabIndex={-1} className="page-title text-3xl md:text-4xl">
                    Analyse a Client Request
                  </h1>
                </div>
                <p className="mt-2 max-w-2xl text-sm" style={{ color: '#705069' }}>
                  Paste the email or chat message below. We separate confirmed facts from unclear or missing details without inventing assumptions.
                </p>
              </div>
              {data && (
                <button type="button" className="btn-outline btn-sm" onClick={() => navigate('results')}>
                  <span>View Results</span>
                  <Icon name="arrow-right" size={14} />
                </button>
              )}
            </div>

            <div className="blush-card p-6 md:p-7">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="req" className="section-title text-base">
                  Client Request
                </label>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.csv,.pdf,.docx"
                    className="hidden"
                    onChange={onFileUpload}
                  />
                  <button
                    type="button"
                    className="btn-outline btn-sm"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Icon name="upload" size={14} />
                    <span>Upload File (.txt, .pdf, .docx)</span>
                  </button>
                </div>
              </div>
              <textarea
                id="req"
                className="blush-input client min-h-[220px] resize-y p-4 text-[15px]"
                rows="8"
                maxLength={MAX}
                placeholder="Paste the client's message here, or click “Try Sample” below to explore with an example..."
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  setConfirmNew(false)
                }}
              />

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums" style={{ color: '#705069' }}>
                <span>{input.length} / {MAX} characters</span>
                <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
              </div>

              {confirmNew && (
                <div className="status-unclear mt-4 flex items-start gap-2.5 rounded-xl px-4 py-3 text-xs font-semibold">
                  <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                  <span>This replaces your current active draft. A snapshot of the previous brief will be kept in My Briefs.</span>
                </div>
              )}

              <div className="mt-6 flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: '#EACBD5' }}>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    className="btn-outline w-full sm:w-auto"
                    disabled={!input && !confirmNew}
                    onClick={() => { setInput(''); setConfirmNew(false) }}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    className="btn-secondary w-full sm:w-auto"
                    onClick={() => { setInput(SAMPLE); setConfirmNew(false) }}
                  >
                    <Icon name="spark" size={15} />
                    <span>Try Sample</span>
                  </button>
                </div>

                <button type="button" className="btn-primary w-full sm:w-auto" disabled={busy} onClick={onAnalyse}>
                  <span>{busy ? 'Analysing…' : confirmNew ? 'Confirm & Analyse Again' : 'Analyse Request'}</span>
                  {!busy && <Icon name="arrow-right" size={16} />}
                </button>
              </div>
            </div>

            <p className="flex items-start gap-2 text-xs leading-relaxed" style={{ color: '#705069' }}>
              <Icon name="shield" size={15} className="mt-0.5 shrink-0" />
              <span>
                Please remove confidential details before analysing. Your request is processed by the BriefReady AI service.
              </span>
            </p>
          </div>
        )}

        {/* ============ PAGE 3: ANALYSIS RESULTS (EXACT REFERENCE MATCH) ============ */}
        {page === 'results' && (
          <div key="page-results" className="view-enter space-y-6">
            {!data ? (
              <div className="blush-card flex flex-col items-center justify-center px-6 py-16 text-center">
                <h1 ref={headingRef} tabIndex={-1} className="page-title text-2xl">
                  No analysis results yet
                </h1>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  Paste and analyse a client request first.
                </p>
                <button type="button" className="btn-primary mt-5" onClick={() => navigate('new')}>
                  New Analysis
                </button>
              </div>
            ) : (
              <>
                {/* Breadcrumb + Heading with burst marks + Action Buttons */}
                <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                  <div className="relative">
                    <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-xs font-medium md:text-sm" style={{ color: '#452343' }}>
                      <button type="button" className="hover:underline" onClick={() => navigate('dashboard')}>Dashboard</button>
                      <Icon name="chevron-right" size={13} className="text-[#994F7E]" />
                      <button type="button" className="hover:underline" onClick={() => navigate('new')}>New Analysis</button>
                      <Icon name="chevron-right" size={13} className="text-[#994F7E]" />
                      <span className="font-semibold" style={{ color: '#452343' }}>Results</span>
                    </nav>

                    <div className="relative">
                      <BurstMark className="absolute -left-9 -top-1 hidden xl:block" />
                      <h1 ref={headingRef} tabIndex={-1} className="page-title text-3xl md:text-[42px]">
                        Analysis Results
                      </h1>
                    </div>

                    <p className="mt-2 max-w-xl text-sm md:text-[15px]" style={{ color: '#452343' }}>
                      {data.title} · {data.items.length} requirements extracted · {data.questions.length} follow-up questions
                    </p>
                  </div>

                  {/* Action Buttons with decorative burst marks above Generate Brief */}
                  <div className="relative flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <BurstMark flip className="absolute -right-6 -top-8 hidden xl:block" />
                    <button type="button" className="btn-outline w-full sm:w-auto" onClick={() => navigate('new')}>
                      <Icon name="arrow-left" size={16} />
                      <span>Back to Request</span>
                    </button>
                    <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => navigate('brief')}>
                      <span>Generate Brief</span>
                      <Icon name="arrow-right" size={16} />
                    </button>
                  </div>
                </div>

                {/* THREE EQUAL-HEIGHT HORIZONTAL STATUS CARDS WITH ORGANIC WAVES */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {[
                    {
                      id: 'confirmed',
                      label: 'CONFIRMED',
                      sub: 'Verified requirement',
                      count: counts.confirmed,
                      cls: 'status-tile-confirmed',
                      waveA: '#A8E2B3',
                      waveB: '#8FD59C',
                      ringColor: '#16944F',
                    },
                    {
                      id: 'unclear',
                      label: 'UNCLEAR',
                      sub: 'Mentioned but needs clarification',
                      count: counts.unclear,
                      cls: 'status-tile-unclear',
                      waveA: '#F8C094',
                      waveB: '#F4A970',
                      ringColor: '#E45C0E',
                    },
                    {
                      id: 'missing',
                      label: 'MISSING',
                      sub: 'Not mentioned in the request',
                      count: counts.missing,
                      cls: 'status-tile-missing',
                      waveA: '#FCA5A5',
                      waveB: '#F87171',
                      ringColor: '#DC2626',
                    },
                  ].map((s) => {
                    const selected = statusFilter === s.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(selected ? 'all' : s.id)
                          setResultsTab('requirements')
                        }}
                        className={`${s.cls} relative flex min-h-[146px] items-center justify-between overflow-hidden rounded-[20px] px-6 py-5 text-left`}
                        style={selected ? { boxShadow: `0 0 0 2.5px ${s.ringColor}` } : undefined}
                      >
                        <CardWave back={s.waveA} front={s.waveB} />
                        <div className="relative z-10 pr-2">
                          <p className="text-[13px] font-extrabold tracking-wider">{s.label}</p>
                          <p className="mt-1.5 text-[40px] font-extrabold leading-none tabular-nums">{s.count}</p>
                          <p className="mt-2.5 max-w-[165px] text-[13px] font-medium leading-snug">{s.sub}</p>
                        </div>
                        <StatusEmblem status={s.id} />
                      </button>
                    )
                  })}
                </div>

                {/* Long Rounded Pill Tab Container */}
                <div role="tablist" aria-label="Results view" className="pill-tabs">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultsTab === 'requirements'}
                    className="pill-tab"
                    onClick={() => setResultsTab('requirements')}
                  >
                    Requirements ({data.items.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultsTab === 'source'}
                    className="pill-tab"
                    onClick={() => setResultsTab('source')}
                  >
                    Original Request
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultsTab === 'dependencies'}
                    className="pill-tab"
                    onClick={() => {
                      setResultsTab('dependencies')
                      if (!depData && !depBusy) loadDependencies()
                    }}
                  >
                    Dependencies
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultsTab === 'feasibility'}
                    className="pill-tab"
                    onClick={() => setResultsTab('feasibility')}
                  >
                    Feasibility
                  </button>
                </div>

                {/* Tab Panel: Original Client Request */}
                {resultsTab === 'source' && (
                  <div className="view-enter">
                    <Source text={data.source} active={active} />
                  </div>
                )}

                {/* Tab Panel: Visual Dependency Graph */}
                {resultsTab === 'dependencies' && (
                  <div className="view-enter">
                    <DependencyGraph data={depData} busy={depBusy} onRefresh={loadDependencies} />
                  </div>
                )}

                {/* Tab Panel: Project Feasibility Report */}
                {resultsTab === 'feasibility' && (
                  <div className="view-enter">
                    <FeasibilityPanel report={data.feasibility} />
                  </div>
                )}

                {/* Tab Panel: Requirements List */}
                {resultsTab === 'requirements' && (
                  <div className="view-enter space-y-4">
                    {/* Optional mini filter row */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter requirements by status">
                        {[
                          { id: 'all', label: `All (${data.items.length})`, cls: statusFilter === 'all' ? 'status-mauve' : 'status-neutral' },
                          { id: 'confirmed', label: `Confirmed (${counts.confirmed})`, cls: statusFilter === 'confirmed' ? 'bg-[#16944F] text-white border-[#16944F]' : 'status-confirmed' },
                          { id: 'unclear', label: `Unclear (${counts.unclear})`, cls: statusFilter === 'unclear' ? 'bg-[#E45C0E] text-white border-[#E45C0E]' : 'status-unclear' },
                          { id: 'missing', label: `Missing (${counts.missing})`, cls: statusFilter === 'missing' ? 'bg-[#DC2626] text-white border-[#DC2626]' : 'status-missing' },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${tab.cls}`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      <button type="button" className="btn-ghost" onClick={() => setResultsTab('source')}>
                        <Icon name="file" size={14} />
                        <span>View Original Request</span>
                      </button>
                    </div>

                    {visibleItems.length === 0 ? (
                      <div className="blush-card p-8 text-center text-sm" style={{ color: '#705069' }}>
                        No requirements match this filter.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {visibleItems.map((i) => {
                          const isSelected = active?.id === i.id
                          return (
                            <div
                              key={i.id}
                              className="blush-card p-5"
                              style={i.status === 'missing' ? { borderColor: '#F5A3A3', borderLeft: '4px solid #DC2626', background: '#FEF2F2' } : undefined}
                            >
                              <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <label htmlFor={`res-${i.id}`} className="text-sm font-bold" style={{ color: '#452343' }}>
                                    {i.text}
                                  </label>
                                  <span className="status-neutral rounded-full px-2 py-0.5 text-[11px] font-medium">
                                    {TYPE_LABELS[i.type] ?? i.type}
                                  </span>
                                  {i.edited && (
                                    <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: '#F7CFDB', color: '#452343' }}>
                                      Edited by you
                                    </span>
                                  )}
                                  {!i.edited && i.fromReply && (
                                    <span className="status-confirmed rounded-full px-2 py-0.5 text-[11px] font-semibold">
                                      From client&apos;s reply
                                    </span>
                                  )}
                                </div>
                                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold status-${i.status}`}>
                                  {GROUPS[i.status]}
                                </span>
                              </div>

                              <input
                                id={`res-${i.id}`}
                                className="blush-input"
                                placeholder="To be confirmed"
                                value={valueOf(i)}
                                onChange={(e) => patch(i.id, { value: e.target.value, edited: true })}
                              />

                              {i.quote && (
                                <button
                                  type="button"
                                  className={`evidence-quote mt-3 is-${i.status} ${isSelected ? 'is-active' : ''}`}
                                  onClick={() => {
                                    setActive({ ...i })
                                    setResultsTab('source')
                                  }}
                                >
                                  <span className="min-w-0 flex-1">“{i.quote}”</span>
                                  <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-bold" style={{ color: '#994F7E' }}>
                                    {isSelected ? 'Highlighted' : 'Highlight quote'}
                                    <Icon name="arrow-right" size={12} />
                                  </span>
                                </button>
                              )}

                              {i.flag && (
                                <div className="status-unclear mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-semibold">
                                  <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
                                  <span>
                                    {i.status === 'missing'
                                      ? 'Not mentioned in the request; please confirm.'
                                      : `Needs your review: ${i.flag}`}
                                  </span>
                                </div>
                              )}

                              {i.status === 'missing' && (
                                <div className="mt-2.5 flex justify-end">
                                  <button
                                    type="button"
                                    className="btn-ghost"
                                    style={{ color: '#B91C1C' }}
                                    onClick={() =>
                                      setData((d) => ({
                                        ...d,
                                        items: d.items.filter((x) => x.id !== i.id),
                                        questions: d.questions.filter((q) => q.itemId !== i.id),
                                      }))
                                    }
                                  >
                                    <Icon name="trash" size={14} />
                                    <span>Dismiss suggestion</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ============ PAGE 4: EDITABLE BRIEF ============ */}
        {page === 'brief' && (
          <div key="page-brief" className="view-enter mx-auto max-w-4xl space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#705069' }}>
                  <button type="button" className="hover:underline" onClick={() => navigate('dashboard')}>Dashboard</button>
                  <Icon name="chevron-right" size={13} className="text-[#994F7E]" />
                  <span style={{ color: '#452343' }}>My Briefs</span>
                </nav>
                <div className="relative">
                  <BurstMark className="absolute -left-9 -top-1 hidden xl:block" />
                  <h1 ref={headingRef} tabIndex={-1} className="page-title text-3xl md:text-4xl">
                    Your Project Brief
                  </h1>
                </div>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  {data ? data.title : 'Analyse a client request to generate an editable project document.'}
                </p>
              </div>

              {data && (
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    className="btn-outline w-full sm:w-auto"
                    onClick={() => {
                      saveDraftSnapshot(data)
                      setNote({ text: 'Draft saved to this session.', kind: 'success' })
                    }}
                  >
                    <Icon name="save" size={15} />
                    <span>Save Draft</span>
                  </button>
                  <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => copy(briefText(), 'Brief')}>
                    <Icon name="copy" size={15} />
                    <span>Copy Brief</span>
                  </button>
                </div>
              )}
            </div>

            {!data ? (
              <div className="blush-card flex flex-col items-center justify-center px-6 py-16 text-center">
                <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: '#994F7E' }}>
                  <Icon name="file" size={24} />
                </span>
                <h2 className="font-heading text-lg font-bold">No project brief yet</h2>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  Analyse a client request to create your structured, shareable brief.
                </p>
                <button type="button" className="btn-primary mt-5" onClick={() => navigate('new')}>
                  New Analysis
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <section className="blush-card relative overflow-hidden p-6">
                  <svg aria-hidden="true" viewBox="0 0 360 120" preserveAspectRatio="none" className="pointer-events-none absolute right-0 top-0 h-full w-1/2 opacity-50">
                    <path d="M120 120 C190 70, 250 15, 360 0 L360 120 Z" fill="#FCE8EE" />
                  </svg>
                  <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: '#994F7E' }}>
                      Project Goal
                    </h2>
                    {!editingGoal && (
                      <button type="button" className="btn-ghost" onClick={() => setEditingGoal(true)}>
                        <Icon name="edit" size={14} />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                  {editingGoal ? (
                    <div className="relative z-10 flex flex-col gap-2 sm:flex-row">
                      <input
                        className="blush-input flex-1 text-base font-bold"
                        value={data.title}
                        autoFocus
                        onChange={(e) => setData((d) => ({ ...d, title: e.target.value }))}
                      />
                      <button type="button" className="btn-success btn-sm" onClick={() => setEditingGoal(false)}>
                        <Icon name="check" size={14} />
                        <span>Done</span>
                      </button>
                    </div>
                  ) : (
                    <p className="font-heading relative z-10 text-2xl font-bold" style={{ color: '#452343' }}>
                      {data.title}
                    </p>
                  )}
                </section>

                {renderBriefCard(
                  'Deliverables',
                  'Deliverables and features backed by a quote, your edit, or a client reply.',
                  checklistItems,
                  'No confirmed deliverables yet. Edit items or process a client reply to add them.'
                )}

                <section className="blush-card p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: '#EACBD5' }}>
                    <div>
                      <h2 className="section-title text-lg">Requirements Checklist</h2>
                      <p className="mt-0.5 text-xs font-semibold" style={{ color: '#994F7E' }}>
                        {doneCount} of {checklistItems.length} completed
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={checklistItems.length === 0}
                      onClick={() => copy(checklistText(), 'Checklist')}
                    >
                      <Icon name="copy" size={14} />
                      <span>Copy Checklist</span>
                    </button>
                  </div>

                  {checklistItems.length === 0 ? (
                    <p className="rounded-xl border px-4 py-3 text-sm" style={{ background: '#FFF8F6', color: '#705069', borderColor: '#EACBD5' }}>
                      Confirmed deliverables appear here as checkable items.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {checklistItems.map((i) => (
                        <label
                          key={i.id}
                          className="flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm"
                          style={{
                            borderColor: i.done ? '#A8E2B3' : '#EACBD5',
                            background: i.done ? '#D4F1D9' : '#FFF8F6',
                            color: i.done ? '#12633B' : '#452343',
                          }}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded accent-[#16944F]"
                            checked={!!i.done}
                            onChange={(e) => patch(i.id, { done: e.target.checked })}
                          />
                          <span className={i.done ? 'font-semibold line-through' : 'font-semibold'}>
                            {valueOf(i)}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </section>

                {renderBriefCard('Responsibilities', 'Ownership across client and delivery team.', data.items.filter((i) => i.type === 'responsibility'), 'No responsibilities specified yet — To be confirmed.')}
                {renderBriefCard('Constraints', 'Security, technical, compliance, or scope boundaries.', data.items.filter((i) => i.type === 'constraint'), 'No constraints specified yet.')}
                {renderBriefCard('Deadline', 'Target dates and timeline milestones.', data.items.filter((i) => i.type === 'date'), 'No deadline confirmed yet — To be confirmed.')}
                {renderBriefCard('Outstanding Decisions', 'Open decisions and unconfirmed fields remaining as “To be confirmed”.', data.items.filter((i) => i.type === 'decision' || (!settled(i) && !['constraint', 'date', 'responsibility'].includes(i.type))), 'All decisions are currently accounted for.')}

                {savedDrafts.length > 0 && (
                  <section className="blush-card p-6">
                    <h2 className="section-title mb-3 text-lg">Saved Drafts ({savedDrafts.length})</h2>
                    <div className="space-y-3">
                      {savedDrafts.map((d) => (
                        <details key={d.id} className="rounded-xl border px-4 py-3" style={{ borderColor: '#EACBD5', background: '#FFF8F6' }}>
                          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-bold" style={{ color: '#452343' }}>
                            <span>{d.title}</span>
                            <span className="text-xs font-medium tabular-nums" style={{ color: '#705069' }}>Saved at {d.savedAt}</span>
                          </summary>
                          <pre className="mt-3 whitespace-pre-wrap rounded-lg border bg-white p-3.5 font-sans text-xs leading-relaxed" style={{ borderColor: '#EACBD5', color: '#452343' }}>
                            {d.text}
                          </pre>
                        </details>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============ PAGE 5: CLARIFICATION QUESTIONS & REPLY ============ */}
        {page === 'clarify' && (
          <div key="page-clarify" className="view-enter mx-auto max-w-5xl space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#705069' }}>
                  <button type="button" className="hover:underline" onClick={() => navigate('dashboard')}>Dashboard</button>
                  <Icon name="chevron-right" size={13} className="text-[#994F7E]" />
                  <span style={{ color: '#452343' }}>Clarification</span>
                </nav>
                <h1 ref={headingRef} tabIndex={-1} className="page-title text-3xl md:text-4xl">
                  Clarification Questions &amp; Reply
                </h1>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  Send these prioritised questions, then paste the client&apos;s reply (e.g. 1A, 2B) to update your brief safely.
                </p>
              </div>

              {data && data.questions.length > 0 && (
                <button type="button" className="btn-outline w-full md:w-auto" onClick={() => copy(questionsText(), 'All questions')}>
                  <Icon name="copy" size={15} />
                  <span>Copy All Questions</span>
                </button>
              )}
            </div>

            {!data ? (
              <div className="blush-card flex flex-col items-center justify-center px-6 py-16 text-center">
                <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: '#994F7E' }}>
                  <Icon name="chat" size={24} />
                </span>
                <h2 className="font-heading text-lg font-bold">No questions generated yet</h2>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  Analyse a client request to generate prioritised follow-up questions.
                </p>
                <button type="button" className="btn-primary mt-5" onClick={() => navigate('new')}>
                  New Analysis
                </button>
              </div>
            ) : (
              <>
                <section className="space-y-3.5">
                  <h2 className="section-title text-lg">Prioritised Questions ({data.questions.length})</h2>
                  {data.questions.map((q, n) => {
                    const qNum = q.number ?? n + 1
                    const prio = priorityOf(q.priority, n)
                    const isEditing = editingQuestionId === q.id
                    const isAnswered = answeredIds.includes(q.itemId)
                    const choiceList = q.choices?.length
                      ? q.choices
                      : (q.options || []).map((t, k) => ({ label: 'ABC'[k] ?? String(k + 1), text: t }))
                    return (
                      <div key={q.id} className="blush-card p-5">
                        <div className="flex flex-wrap items-start gap-4">
                          <span
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums text-white"
                            style={{ background: isAnswered ? '#16944F' : '#994F7E' }}
                          >
                            {isAnswered ? <Icon name="check" size={15} /> : qNum}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="mb-1.5 flex flex-wrap items-center gap-2">
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${prio.cls}`}>{prio.label}</span>
                              {isAnswered && <span className="status-confirmed rounded-full px-2.5 py-0.5 text-[11px] font-bold">Answered</span>}
                            </div>

                            {isEditing ? (
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <input
                                  className="blush-input flex-1"
                                  value={q.text}
                                  autoFocus
                                  onChange={(e) =>
                                    setData((d) => ({
                                      ...d,
                                      questions: d.questions.map((item) => (item.id === q.id ? { ...item, text: e.target.value } : item)),
                                    }))
                                  }
                                />
                                <button type="button" className="btn-success btn-sm" onClick={() => setEditingQuestionId(null)}>
                                  <Icon name="check" size={14} />
                                  <span>Done</span>
                                </button>
                              </div>
                            ) : (
                              <p className="text-[15px] font-bold" style={{ color: '#452343' }}>{q.text}</p>
                            )}

                            {choiceList.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {choiceList.map((c, k) => (
                                  <span
                                    key={k}
                                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                                    style={{ background: '#FFF8F6', borderColor: '#EACBD5', color: '#452343' }}
                                  >
                                    <strong style={{ color: '#994F7E' }}>{c.label})</strong>
                                    {c.text}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {!isEditing && (
                              <button type="button" className="btn-ghost" onClick={() => setEditingQuestionId(q.id)}>
                                <Icon name="edit" size={14} />
                                <span>Edit</span>
                              </button>
                            )}
                            <button type="button" className="btn-ghost" onClick={() => copy(formatQuestion(q, n), `Question ${qNum}`)}>
                              <Icon name="copy" size={14} />
                              <span>Copy</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </section>

                <section className="blush-card p-6 md:p-7">
                  <h2 className="section-title text-lg">Client&apos;s Reply</h2>
                  <p className="mt-1 text-sm" style={{ color: '#705069' }}>
                    Paste the client&apos;s reply below (for example: 1A, 2B). Any requirement you manually edited is protected and never silently overwritten.
                  </p>
                  <label htmlFor="reply" className="sr-only">Client reply</label>
                  <textarea
                    id="reply"
                    className="blush-input client mt-4 min-h-[140px] resize-y p-4 text-[15px]"
                    rows="5"
                    placeholder="Paste client reply here, e.g. 1A, 2B"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                  />
                  <div className="mt-4 flex justify-end">
                    <button type="button" className="btn-primary w-full sm:w-auto" disabled={busy} onClick={onReply}>
                      <span>{busy ? 'Processing…' : 'Process Reply'}</span>
                      {!busy && <Icon name="arrow-right" size={16} />}
                    </button>
                  </div>
                </section>

                {(appliedChanges.length > 0 || heldChanges.length > 0 || changes.length > 0) && (
                  <>
                    <div className="blush-card flex flex-wrap items-center justify-between gap-3 p-4">
                      <p className="text-sm font-semibold" style={{ color: '#452343' }}>
                        Reply processed. Review the updates below or jump directly to your updated workspace:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => {
                            setResultsTab('requirements')
                            navigate('results')
                          }}
                        >
                          <span>View Updated Results</span>
                          <Icon name="arrow-right" size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-outline btn-sm"
                          onClick={() => {
                            setResultsTab('dependencies')
                            navigate('results')
                            if (!depData && !depBusy) loadDependencies()
                          }}
                        >
                          <Icon name="git-branch" size={14} />
                          <span>Dependency Graph</span>
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => {
                            setResultsTab('feasibility')
                            navigate('results')
                          }}
                        >
                          <span>Feasibility</span>
                        </button>
                        <button
                          type="button"
                          className="btn-outline btn-sm"
                          onClick={() => navigate('brief')}
                        >
                          <Icon name="file" size={14} />
                          <span>Open Brief</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <section className="blush-card p-5" style={{ borderTop: '3px solid #16944F' }}>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="font-heading text-base font-bold" style={{ color: '#12633B' }}>Updated</h3>
                        <span className="status-confirmed rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">{appliedChanges.length}</span>
                      </div>
                      {appliedChanges.length === 0 ? (
                        <p className="text-xs" style={{ color: '#705069' }}>No fields updated yet.</p>
                      ) : (
                        <ul className="space-y-2.5">
                          {appliedChanges.map((c, idx) => (
                            <li key={idx} className="status-confirmed rounded-xl p-3.5 text-xs">
                              <p className="font-bold">{c.label}</p>
                              <p className="mt-1">{c.old} → <strong>{c.value}</strong></p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="blush-card p-5" style={{ borderTop: '3px solid #E45C0E' }}>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="font-heading text-base font-bold" style={{ color: '#A83A16' }}>Unresolved</h3>
                        <span className="status-unclear rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">{unresolvedQuestions.length}</span>
                      </div>
                      {unresolvedQuestions.length === 0 ? (
                        <p className="text-xs font-bold" style={{ color: '#12633B' }}>All questions answered.</p>
                      ) : (
                        <ul className="space-y-2.5">
                          {unresolvedQuestions.map((q) => (
                            <li key={q.id} className="rounded-xl border p-3.5 text-xs font-medium" style={{ background: '#FFF8F6', borderColor: '#EACBD5', color: '#452343' }}>
                              {q.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="blush-card p-5" style={{ background: '#FEF2F2', borderColor: '#F5A3A3', borderTop: '3px solid #DC2626' }}>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="font-heading text-base font-bold" style={{ color: '#B91C1C' }}>Conflicts</h3>
                        <span className="status-missing rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">{heldChanges.length}</span>
                      </div>
                      {heldChanges.length === 0 ? (
                        <p className="text-xs" style={{ color: '#705069' }}>No conflicts detected.</p>
                      ) : (
                        <ul className="space-y-2.5">
                          {changes.map((c, k) =>
                            c.held ? (
                              <li key={k} className="status-conflict rounded-xl p-3.5 text-xs">
                                <p className="font-bold">{c.label}</p>
                                <p className="mt-1">Kept <strong>{c.old}</strong> (reply suggested <strong>{c.value}</strong>). {c.why}.</p>
                                <button
                                  type="button"
                                  className="btn-outline btn-sm mt-2.5 bg-white"
                                  onClick={() => {
                                    if (c.nextItem) {
                                      setData((prev) => ({
                                        ...prev,
                                        items: prev.items.map((x) =>
                                          x.id === c.itemId
                                            ? { ...c.nextItem, edited: false, fromReply: true, value: c.nextItem.status === 'confirmed' ? c.nextItem.text : c.value }
                                            : x
                                        ),
                                      }))
                                    } else {
                                      patch(c.itemId, { value: c.value, fromReply: true, edited: false })
                                    }
                                    setChanges(changes.map((x, j) => (j === k ? { ...x, held: false, applied: true } : x)))
                                    if (c.itemId) setAnsweredIds((prev) => [...new Set([...prev, c.itemId])])
                                  }}
                                >
                                  Use the reply anyway
                                </button>
                              </li>
                            ) : null
                          )}
                        </ul>
                      )}
                    </section>
                  </div>
                  </>
                )}

                {impacts.length > 0 && (
                  <section className="space-y-4">
                    <div>
                      <h2 className="section-title text-lg">
                        Change Impact Analysis ({impacts.length})
                      </h2>
                      <p className="mt-0.5 text-xs" style={{ color: '#705069' }}>
                        Consequences across the project and affected requirements that should be reviewed.
                      </p>
                    </div>

                    <div className="space-y-3.5">
                      {impacts.map((imp, idx) => {
                        const badgeCls =
                          imp.change_status === 'Updated'
                            ? 'status-confirmed'
                            : imp.change_status === 'Conflict'
                              ? 'status-missing'
                              : 'status-unclear'
                        const border =
                          imp.change_status === 'Updated'
                            ? '#16944F'
                            : imp.change_status === 'Conflict'
                              ? '#DC2626'
                              : '#E45C0E'
                        return (
                          <div key={idx} className="blush-card p-5" style={{ borderLeft: `4px solid ${border}` }}>
                            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-bold" style={{ color: '#452343' }}>
                                Change: “{imp.change}”
                              </p>
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeCls}`}>
                                {imp.change_status}
                              </span>
                            </div>

                            {imp.topics?.length > 0 && (
                              <div className="mb-3 flex flex-wrap gap-1.5">
                                {imp.topics.map((t, k) => (
                                  <span key={k} className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: '#F7CFDB', color: '#452343' }}>
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}

                            {imp.potential_impacts?.length > 0 && (
                              <div className="mb-3">
                                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: '#994F7E' }}>
                                  Potential Impacts
                                </p>
                                <ul className="list-disc space-y-1 pl-5 text-xs font-medium" style={{ color: '#452343' }}>
                                  {imp.potential_impacts.map((pt, k) => (
                                    <li key={k}>{pt}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {imp.affected_requirements?.length > 0 && (
                              <div className="mb-3">
                                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: '#994F7E' }}>
                                  Affected Requirements to Review
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {imp.affected_requirements.map((ar) => (
                                    <span
                                      key={ar.id}
                                      className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                                      style={{ background: '#FFF8F6', borderColor: '#EACBD5', color: '#452343' }}
                                    >
                                      <span>{ar.description}</span>
                                      <span className="status-neutral rounded-full px-1.5 py-0.5 text-[10px]">{ar.status}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            <p className="text-xs font-semibold" style={{ color: '#994F7E' }}>
                              Recommendation: {imp.recommendation}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )}

                {replyLog.length > 0 && (
                  <section className="blush-card p-6">
                    <h2 className="section-title mb-3 flex items-center gap-2 text-base">
                      <Icon name="clock" size={16} />
                      Reply History (This Session)
                    </h2>
                    <div className="space-y-2.5">
                      {replyLog.map((entry) => (
                        <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs" style={{ borderColor: '#EACBD5', background: '#FFF8F6' }}>
                          <div>
                            <span className="client font-semibold" style={{ color: '#452343' }}>“{entry.reply}”</span>
                            <span className="ml-2 font-medium tabular-nums" style={{ color: '#705069' }}>{entry.time}</span>
                          </div>
                          <div className="flex gap-1.5">
                            <span className="status-confirmed rounded-full px-2.5 py-0.5 font-bold">{entry.applied} applied</span>
                            {entry.held > 0 && <span className="status-missing rounded-full px-2.5 py-0.5 font-bold">{entry.held} conflict</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* ============ PAGE 6: SCOPE CHECK ============ */}
        {page === 'scope' && (
          <div key="page-scope" className="view-enter mx-auto max-w-4xl space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#705069' }}>
                  <button type="button" className="hover:underline" onClick={() => navigate('dashboard')}>Dashboard</button>
                  <Icon name="chevron-right" size={13} className="text-[#994F7E]" />
                  <span style={{ color: '#452343' }}>Scope Check</span>
                </nav>
                <h1 ref={headingRef} tabIndex={-1} className="page-title text-3xl md:text-4xl">
                  Scope Change Check
                </h1>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  Paste a later client message to check whether it is already included, a modification, or a brand-new requirement.
                </p>
              </div>
              {data && (
                <button type="button" className="btn-outline btn-sm" onClick={() => navigate('results')}>
                  <span>Back to Results</span>
                  <Icon name="arrow-right" size={14} />
                </button>
              )}
            </div>

            {!data ? (
              <div className="blush-card flex flex-col items-center justify-center px-6 py-16 text-center">
                <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: '#994F7E' }}>
                  <Icon name="shield-alert" size={24} />
                </span>
                <h2 className="font-heading text-lg font-bold">No agreed scope yet</h2>
                <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                  Analyse the original client request first so BriefReady has a baseline scope to compare against.
                </p>
                <button type="button" className="btn-primary mt-5" onClick={() => navigate('new')}>
                  New Analysis
                </button>
              </div>
            ) : (
              <>
                <section className="blush-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: '#994F7E' }}>Original Agreed Scope</p>
                      <p className="mt-0.5 text-sm font-bold" style={{ color: '#452343' }}>
                        {data.title} · {data.items.length} tracked requirements
                      </p>
                    </div>
                    <span className="status-confirmed rounded-full px-3 py-1 text-xs font-bold">
                      {counts.confirmed} Confirmed deliverables &amp; features
                    </span>
                  </div>
                </section>

                <section className="blush-card p-6 md:p-7">
                  <label htmlFor="scope-req" className="section-title mb-2 block text-base">
                    New Client Message
                  </label>
                  <textarea
                    id="scope-req"
                    className="blush-input client min-h-[150px] resize-y p-4 text-[15px]"
                    rows="5"
                    maxLength={MAX}
                    placeholder="e.g. Can we also add SMS notifications whenever someone claims an item?"
                    value={scopeInput}
                    onChange={(e) => setScopeInput(e.target.value)}
                  />
                  <div className="mt-5 flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: '#EACBD5' }}>
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <button
                        type="button"
                        className="btn-outline w-full sm:w-auto"
                        disabled={!scopeInput}
                        onClick={() => { setScopeInput(''); setScopeResult(null) }}
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        className="btn-secondary w-full sm:w-auto"
                        onClick={() => setScopeInput('Can we also add SMS notifications whenever someone claims an item?')}
                      >
                        <Icon name="spark" size={15} />
                        <span>Try Example</span>
                      </button>
                    </div>
                    <button type="button" className="btn-primary w-full sm:w-auto" disabled={scopeBusy} onClick={onScopeCheck}>
                      <span>{scopeBusy ? 'Checking Scope…' : 'Check Scope Change'}</span>
                      {!scopeBusy && <Icon name="arrow-right" size={16} />}
                    </button>
                  </div>
                </section>

                {scopeResult && (
                  <section className="space-y-4">
                    <div className="blush-card p-5">
                      <h2 className="section-title text-base">Scope Comparison Summary</h2>
                      <p className="mt-1 text-sm" style={{ color: '#452343' }}>{scopeResult.summary}</p>
                    </div>

                    <div className="space-y-3.5">
                      {(scopeResult.items || []).map((item, idx) => {
                        const cls =
                          item.classification === 'Already included'
                            ? 'status-confirmed'
                            : item.classification === 'Modification'
                              ? 'status-unclear'
                              : 'status-missing'
                        const border =
                          item.classification === 'Already included'
                            ? '#16944F'
                            : item.classification === 'Modification'
                              ? '#E45C0E'
                              : '#DC2626'
                        return (
                          <div
                            key={idx}
                            className="blush-card p-5"
                            style={{ borderLeft: `4px solid ${border}` }}
                          >
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-bold" style={{ color: '#452343' }}>{item.title}</h3>
                              <span className={`rounded-full px-3 py-1 text-xs font-bold ${cls}`}>
                                {item.classification}
                              </span>
                            </div>
                            {item.quote && (
                              <p className="mb-2.5 rounded-xl border px-3.5 py-2 text-xs italic" style={{ background: '#FFF8F6', borderColor: '#EACBD5', color: '#452343' }}>
                                “{item.quote}”
                              </p>
                            )}
                            <p className="text-sm font-medium" style={{ color: '#452343' }}>
                              {item.comparison}
                            </p>
                            <p className="mt-2 text-xs font-semibold" style={{ color: '#994F7E' }}>
                              Recommendation: {item.recommendation}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* ============ PAGE 7: SETTINGS ============ */}
        {page === 'settings' && (
          <div key="page-settings" className="view-enter mx-auto max-w-3xl space-y-6">
            <div>
              <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#705069' }}>
                <button type="button" className="hover:underline" onClick={() => navigate('dashboard')}>Dashboard</button>
                <Icon name="chevron-right" size={13} className="text-[#994F7E]" />
                <span style={{ color: '#452343' }}>Settings</span>
              </nav>
              <h1 ref={headingRef} tabIndex={-1} className="page-title text-3xl md:text-4xl">
                Settings
              </h1>
              <p className="mt-1.5 text-sm" style={{ color: '#705069' }}>
                Workspace status, privacy information, and session controls.
              </p>
            </div>

            <section className="blush-card flex flex-wrap items-center justify-between gap-4 p-6">
              <div>
                <h2 className="section-title text-base">Analysis Service</h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: '#705069' }}>
                  Connected to the live BriefReady AI service for requirement analysis, scope checks, and clarification.
                </p>
              </div>
              <span className="status-confirmed rounded-full px-3 py-1 text-xs font-bold">
                Live AI Ready
              </span>
            </section>

            <section className="blush-card p-6">
              <h2 className="section-title mb-2 text-base">Privacy &amp; Data</h2>
              <p className="text-xs leading-relaxed" style={{ color: '#705069' }}>
                Your edits, saved drafts, and reply history stay in your browser for this session only. Remove confidential client details before analysing a request.
              </p>
            </section>

            <section className="blush-card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between" style={{ background: '#FEF2F2', borderColor: '#F5A3A3' }}>
              <div>
                <h2 className="font-heading text-base font-bold" style={{ color: '#B91C1C' }}>Reset Session Data</h2>
                <p className="mt-1 text-xs" style={{ color: '#705069' }}>
                  Removes the active request, edits, saved drafts, and reply history from browser memory.
                </p>
              </div>
              <button type="button" className="btn-destructive w-full sm:w-auto" onClick={clearSession}>
                <Icon name="trash" size={15} />
                <span>Clear all</span>
              </button>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
