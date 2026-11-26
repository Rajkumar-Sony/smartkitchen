type PersistOptions = { refreshWorkspace?: boolean }

export async function persist(path: string, method: 'POST' | 'PATCH', body: unknown, options: PersistOptions = {}) {
  if (typeof window === 'undefined' || !('location' in window)) return {}
  const response = await fetch(`/api${path}`, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json().catch(() => ({})) as { message?: string }
  if (!response.ok) throw new Error(result.message || 'Could not save this change.')
  if (options.refreshWorkspace !== false) window.dispatchEvent(new Event('smartkitchen:workspace-refresh'))
  return result
}

export function persistQuietly(path: string, method: 'POST' | 'PATCH', body: unknown, options: PersistOptions = {}) {
  if (typeof window === 'undefined' || !('location' in window)) return
  void persist(path, method, body, options).catch((error: unknown) => console.error('[workspace write]', error instanceof Error ? error.message : 'request failed'))
}
