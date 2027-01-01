import { SAMPLE, mockAnalyze, mockReply } from './mock'

const RAW_URL = (import.meta.env.VITE_API_URL || '').trim()
export const DEMO = RAW_URL === 'demo'
export const API_URL = DEMO ? '' : RAW_URL.replace(/\/$/, '')

const cleanTitle = (text = '') => {
  const trimmed = text.trim().replace(/[.!?]+$/, '')
  if (!trimmed) return ''
  return trimmed.length > 70 ? `${trimmed.slice(0, 67)}...` : trimmed
}

const formatProjectTitle = (items, projectType, fallbackText) => {
  const primary =
    items.find((i) => i.status === 'confirmed' && i.type === 'deliverable') ||
    items.find((i) => i.status === 'confirmed' && i.type === 'feature') ||
    items.find((i) => i.status === 'confirmed') ||
    items.find((i) => i.type === 'deliverable' || i.type === 'feature')

  if (primary?.text) {
    const title = cleanTitle(primary.text)
    if (title) return title
  }

  const firstSentence = cleanTitle(fallbackText?.split(/[.!?\n]/)[0] || '')
  if (firstSentence) return firstSentence

  if (projectType && !['unknown', 'other'].includes(projectType.toLowerCase())) {
    return projectType.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  }
  return 'Client Project Brief'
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
    title: formatProjectTitle(items, res.project_type, res.original_request),
    projectType: res.project_type,
    backendBrief: res.brief,
    checklist,
    items,
    questions,
    feasibility: res.feasibility || null,
    raw: res,
  }
}

async function post(path, body) {
  if (!API_URL) {
    throw new Error('Backend URL is missing. Set VITE_API_URL in your deployment environment variables.')
  }
  let res
  try {
    res = await fetch(API_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Could not connect to the backend. If you are on Vercel, ask your teammate to add this Vercel URL to backend CORS (or wait a few seconds if Render is waking up).')
  }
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
    feasibility: {
      status: 'Needs clarification',
      requested_features: m.items.filter((i) => ['deliverable', 'feature'].includes(i.type)).length,
      confirmed_features: m.items.filter((i) => ['deliverable', 'feature'].includes(i.type) && i.status === 'confirmed').length,
      unresolved_requirements: m.items.filter((i) => i.status !== 'confirmed').length,
      concerns: [
        {
          category: 'Timeline',
          message: 'No exact deadline date is confirmed yet ("before the fest").',
          recommendation: 'Confirm the target launch date before committing to a delivery schedule.',
          requirement_id: 'i5',
          evidence: 'before the fest',
        },
        {
          category: 'Resources',
          message: 'Budget and photo visibility rules are still missing.',
          recommendation: 'Clarify scope boundaries and budget before starting implementation.',
          requirement_id: 'i7',
          evidence: null,
        },
      ],
      disclaimer: 'Feasibility checks highlight risks and missing details; exact completion time cannot be claimed without full information.',
    },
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
      impacts: res.impacts || [],
    }
  }
  const { updates } = mockReply({ reply, questions })
  const mappedUpdates = updates.map((u) => {
    const q = questions.find((x) => x.itemId === u.itemId)
    const item = items.find((x) => x.id === u.itemId)
    return {
      question_id: q?.id ?? null,
      requirement_id: u.itemId,
      answer: u.value,
      status: u.conflict ? 'Conflict' : 'Updated',
      reason: u.conflict || (item ? `Updated from client reply` : ''),
    }
  })
  return {
    analysis: null,
    reply,
    previousBrief: '',
    updates: mappedUpdates,
    impacts: mappedUpdates
      .filter((u) => u.status === 'Updated')
      .map((u) => ({
        requirement_id: u.requirement_id,
        change: u.answer,
        change_status: u.status,
        topics: ['Scope & requirements'],
        affected_requirements: items
          .filter((i) => i.id !== u.requirement_id)
          .slice(0, 2)
          .map((i) => ({ id: i.id, description: i.text, status: i.status })),
        potential_impacts: [
          'Dependent features and assumptions should be reviewed against this answer.',
        ],
        recommendation: 'Review affected requirements before updating the project brief.',
      })),
  }
}

export async function checkScope({ previous, new_request }) {
  if (!DEMO) {
    return post('/scope-check', { previous, new_request })
  }
  return {
    original_brief: '',
    new_request,
    summary: 'Demo mode: 1 new requirement detected outside the original agreed scope.',
    items: [
      {
        title: 'New requested feature',
        classification: 'New requirement',
        matched_requirement_id: null,
        comparison: 'Not present in the original agreed deliverables.',
        recommendation: 'Requires a separate discussion about effort, cost and deadline.',
        quote: new_request.trim().slice(0, 120),
      },
    ],
  }
}

export async function fetchDependencies({ analysis, items }) {
  if (!DEMO && analysis) {
    return post('/dependencies', { analysis })
  }
  const nodes = (items || []).map((i) => ({
    id: i.id,
    label: i.text,
    status: i.status.charAt(0).toUpperCase() + i.status.slice(1),
    category: i.type,
  }))
  const edges = []
  if (nodes.length >= 2) {
    edges.push({
      id: `${nodes[1].id}->${nodes[0].id}`,
      requirement_id: nodes[1].id,
      requirement_label: nodes[1].label,
      depends_on_id: nodes[0].id,
      depends_on_label: nodes[0].label,
      relationship: 'Requires core deliverable',
      reason: 'Dependent features require the primary deliverable to be set up first.',
    })
  }
  if (nodes.length >= 3) {
    edges.push({
      id: `${nodes[2].id}->${nodes[1].id}`,
      requirement_id: nodes[2].id,
      requirement_label: nodes[2].label,
      depends_on_id: nodes[1].id,
      depends_on_label: nodes[1].label,
      relationship: 'Requires item submission',
      reason: 'Approval workflow depends on items being submitted first.',
    })
  }
  return {
    summary: 'Demo mode dependency map generated from current requirements.',
    nodes,
    edges,
    build_order: nodes.map((n) => n.id),
  }
}

export async function extractFile(file) {
  const name = file?.name || 'upload.txt'
  const ext = name.split('.').pop()?.toLowerCase() || ''

  if (DEMO || ['txt', 'md', 'csv'].includes(ext)) {
    if (!['txt', 'md', 'csv'].includes(ext) && DEMO) {
      throw new Error('Demo mode only supports .txt files. Connect the live backend for .pdf and .docx.')
    }
    const text = (await file.text()).trim()
    if (!text) throw new Error('The uploaded file is empty.')
    return { filename: name, text: text.slice(0, 12000), char_count: Math.min(text.length, 12000) }
  }

  if (!API_URL) {
    throw new Error('Backend URL is missing. Set VITE_API_URL in your deployment environment variables.')
  }

  const form = new FormData()
  form.append('file', file)

  let res
  try {
    res = await fetch(`${API_URL}/extract-file`, {
      method: 'POST',
      body: form,
    })
  } catch {
    throw new Error('Could not connect to the backend to read this file. Please try again.')
  }

  if (!res.ok) {
    let msg = 'Could not read this file. Please upload a valid .txt, .pdf, or .docx file.'
    try {
      const err = await res.json()
      if (typeof err?.detail === 'string') msg = err.detail
    } catch {
      // ignore non-JSON error
    }
    throw new Error(msg)
  }
  return res.json()
}
