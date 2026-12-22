// localStorage may refuse: site data blocked, disk full. What it does not take
// is kept until the page closes, so that nobody else has to think about it.

const kept = new Map<string, string>()

export const local = {
  get(key: string): string | null {
    try {
      return kept.get(key) ?? localStorage.getItem(key)
    } catch {
      return null
    }
  },
  /** False when it will be gone with the page. */
  set(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value)
      kept.delete(key)
      return true
    } catch {
      kept.set(key, value)
      return false
    }
  },
  remove(key: string) {
    kept.delete(key)
    try {
      localStorage.removeItem(key)
    } catch {
      /* then it was never there */
    }
  },
  keys(prefix: string): string[] {
    try {
      return Object.keys(localStorage).filter((k) => k.startsWith(prefix))
    } catch {
      return []
    }
  },
}
