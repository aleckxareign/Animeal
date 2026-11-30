import { handleAiChat } from '../../server/gemini-proxy.js'

export default async function handler(req, res) {
  return handleAiChat(req, res)
}
