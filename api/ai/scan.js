import { handleAiScan } from '../../server/gemini-proxy.js'

export default async function handler(req, res) {
  return handleAiScan(req, res)
}
