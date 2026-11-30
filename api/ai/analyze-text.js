import { handleAiAnalyzeText } from '../../server/gemini-proxy.js'

export default async function handler(req, res) {
  return handleAiAnalyzeText(req, res)
}
