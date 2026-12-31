import { SAMPLE, mockAnalyze, mockReply } from './mock'
const URL = import.meta.env.VITE_API_URL
export const DEMO = !URL

async function post(path, body) {
  const res = await fetch(URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error('The server could not finish this. Your text is still here, so try again.')
  return res.json()
}
export async function analyze(request) {
  if (!DEMO) return post('/analyze', { request })
  if (request.trim() !== SAMPLE) throw new Error('Demo mode only analyses the sample request. Set VITE_API_URL to analyse your own.')
  return mockAnalyze()
}
export const sendReply = (body) => (DEMO ? Promise.resolve(mockReply(body)) : post('/reply', body))
