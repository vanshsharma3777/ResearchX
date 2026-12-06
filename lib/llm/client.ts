import { paced } from '@/helper/retryWithDelay';
import { google} from '@ai-sdk/google'
import { wrapLanguageModel } from 'ai';

const STRONG = process.env.STRONG_MODEL ?? "gemini-3.5-flash-lite"
const CHEAP = process.env.CHEAP_MODEL ?? "gemini-3.5-flash-lite"


export default function modelFor(role: "strong" | "cheap") {
  const name = role === "strong" ? STRONG : CHEAP;
  return wrapLanguageModel({
      model: google(name),
      middleware: {
        wrapGenerate: ({ doGenerate }) => paced(name,doGenerate),
      },
    });
}
