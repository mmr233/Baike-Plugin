import { AsyncLocalStorage } from 'node:async_hooks'

// Parallel media batches share the command's counter, never another caller's.
const commands = new AsyncLocalStorage()

export function withTokenUsage(worker) {
  if (commands.getStore()) return worker()
  return commands.run({ promptTokens: 0, completionTokens: 0, totalTokens: 0, missing: 0 }, worker)
}

export function recordTokenUsage(usage) {
  const current = commands.getStore()
  if (!current) return
  if (!usage || !Number.isSafeInteger(usage.totalTokens) || usage.totalTokens <= 0) {
    current.missing++
    return
  }
  for (const key of ['promptTokens', 'completionTokens', 'totalTokens']) {
    if (current[key] === null || !Number.isSafeInteger(usage[key])) current[key] = null
    else current[key] += usage[key]
  }
}

export function getTokenUsage() {
  const current = commands.getStore()
  if (!current?.totalTokens) return null
  const { missing, ...usage } = current
  return missing ? { ...usage, incomplete: true } : usage
}
