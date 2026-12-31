import { SAMPLE, mockAnalyze, mockReply } from './mock'

const RAW_URL = import.meta.env.VITE_API_URL
export const DEMO = RAW_URL === 'demo'
export const API_URL = (DEMO ? '' : RAW_URL || 'https://briefready-88v1.onrender.com').replace(/\/$/, '')

const formatProjectTitle = (projectType, fallbackText) => {
  if (!projectType || projectType === 'unknown') {
    const first = fallbackText?.split(/[.!?\n]/)[0]?.trim()
    return first ? (first.length > 64 ? `${first.slice(0, 61)}...` : first) : 'Client Project Brief'
  }
  return projectType
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

const normalizeCategory = (category = '') => {
  const c = category.toLowerCase()
  if (c.includes('deliverable')) return 'deliverable'
  if (c.includes('feature')) return 'feature'
  if (c.includes('constraint')) return 'constraint'
  if (c.includes('deadline') || c.includes('date')) return 'date'
  if (c.includes('responsib')) return 'responsibility'
  return 'decision'
}

export function normalizeAnalysis(res) {
  const items = (res.requirements || []).map((r) => {
    const status = (r.status || 'Missing').toLowerCase()
    const ev = r.evidence || null
    return {
      id: r.id,
      type: normalizeCategory(r.category),
      rawCategory: r.category,
      status,
      text: r.description,
      quote: ev?.quote || null,
      start: ev?.start ?? null,
      end: ev?.end ?? null,
      evidenceSource: ev?.source || 'original',
      evidenceSourceText: ev?.source_text || null,
      evidence: ev,
      flag: r.review_required ? r.reason : null,
      reason: r.reason || '',
    }
  })

  const questions = (res.questions || []).map((q, idx) => ({
    id: q.id,
    itemId: q.requirement_id,
    number: q.number && q.number > 0 ? q.number : idx + 1,
    priority: q.priority ?? 2,
    text: q.question,
    options: (q.choices || []).map((c) => c.text),
    choices: q.choices || [],
  }))

  const checklist = (res.checklist || []).map((c) => ({
    id: c.id,
    text: c.text,
    checked: Boolean(c.checked),
  }))

  return {
    source: res.original_request,
    title: formatProjectTitle(res.project_type, res.original_request),
    projectType: res.project_type,
    backendBrief: res.brief,
    checklist,
    items,
    questions,
    raw: res,
  }
}

async function post(path, body) {
  const res = await fetch(API_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let msg = 'The server could not finish this. Your text is still here, so try again.'
    try {
      const err = await res.json()
      if (typeof err?.detail === 'string') msg = err.detail
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(msg)
  }
  return res.json()
}

export async function analyze(request) {
  if (!DEMO) {
    const res = await post('/analyze', { request })
    return normalizeAnalysis(res)
  }
  if (request.trim() !== SAMPLE) {
    throw new Error('Demo mode only analyses the sample request. Set VITE_API_URL to analyse your own.')
  }
  const m = mockAnalyze()
  return {
    source: request,
    title: m.title,
    items: m.items.map((i) => ({
      ...i,
      evidenceSource: 'original',
      evidenceSourceText: null,
      evidence: i.quote ? { quote: i.quote, start: i.start, end: i.end, source: 'original', source_text: null } : null,
    })),
    questions: m.questions.map((q, idx) => ({
      ...q,
      number: idx + 1,
      priority: idx <= 1 ? 1 : idx === 2 ? 2 : 3,
      choices: q.options.map((t, k) => ({ label: 'ABC'[k] ?? String(k + 1), text: t })),
    })),
    checklist: [],
    raw: null,
  }
}

export async function sendClarify({ previous, reply, items, questions }) {
  if (!DEMO) {
    const res = await post('/clarify', { previous, reply })
    return {
      analysis: normalizeAnalysis(res.analysis),
      reply: res.reply,
      previousBrief: res.previous_brief,
      updates: res.updates || [],
    }
  }
  const { updates } = mockReply({ reply, questions })
  return {
    analysis: null,
    reply,
    previousBrief: '',
    updates: updates.map((u) => {
      const q = questions.find((x) => x.itemId === u.itemId)
      const item = items.find((x) => x.id === u.itemId)
      return {
        question_id: q?.id ?? null,
        requirement_id: u.itemId,
        answer: u.value,
        status: u.conflict ? 'Conflict' : 'Updated',
        reason: u.conflict || (item ? `Updated from client reply` : ''),
      }
    }),
  }
}
