export const SAMPLE = 'Build a lost-and-found portal for our college fest. Students should upload a photo of found items, and volunteers should approve claims. Make it secure and ready before the fest.'
const item = (id, type, status, text, quote) => {
  const start = quote ? SAMPLE.indexOf(quote) : null
  return { id, type, status, text, quote, start, end: quote ? start + quote.length : null }
}
export const mockAnalyze = () => ({
  title: 'College fest lost-and-found portal',
  items: [
    item('i1', 'deliverable', 'confirmed', 'Lost-and-found portal', 'lost-and-found portal'),
    item('i2', 'feature', 'confirmed', 'Students upload photos of found items', 'upload a photo of found items'),
    item('i3', 'feature', 'confirmed', 'Volunteers approve claims', 'volunteers should approve claims'),
    item('i4', 'constraint', 'unclear', 'Security requirements', 'secure'),
    item('i5', 'date', 'unclear', 'Deadline', 'before the fest'),
    item('i6', 'decision', 'missing', 'Who can view item photos'),
    item('i7', 'decision', 'missing', 'Budget'),
  ],
  questions: [
    { id: 1, itemId: 'i5', text: 'When must the portal be ready?', options: ['One week before the fest', 'The day before the fest', 'Another date'] },
    { id: 2, itemId: 'i6', text: 'Who can view item photos?', options: ['Everyone', 'Logged-in students', 'Volunteers only'] },
    { id: 3, itemId: 'i4', text: 'What should "secure" cover?', options: [] },
    { id: 4, itemId: 'i7', text: 'What is the budget?', options: [] },
  ],
})
// Demo only: the real parsing and conflict checks belong to the backend.
export function mockReply({ reply, questions }) {
  const updates = [...reply.matchAll(/\b(\d+)\s*([A-C])\b/gi)].flatMap(([, n, letter]) => {
    const q = questions[Number(n) - 1]
    const value = q?.options['ABC'.indexOf(letter.toUpperCase())]
    if (!value) return []
    return [{ itemId: q.itemId, value, conflict: value === 'Another date' ? 'No date given yet' : null }]
  })
  return { updates }
}
