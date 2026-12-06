import { google} from '@ai-sdk/google'

const STRONG = process.env.STRONG_MODEL ?? "gemini-3.5-flash-lite"
const CHEAP = process.env.CHEAP_MODEL ?? "gemini-3.5-flash-lite"

export default function modelFor(role: 'strong' | 'cheap') {
  return google(role==='strong' ? STRONG : CHEAP)
}
