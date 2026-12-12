import { processPart } from './agents.mjs'
self.onmessage = ({ data }) => {
  try {
    self.postMessage(processPart(data))
  } catch {
    self.postMessage({ error: true })
  }
}
