export function ordinaryLaunch(href: string, base: string) {
  const root = new URL(base, href).href
  return href === root || href === root + 'index.html'
}

type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem'>

export function preference(key: string, stores: StorageAccess[]) {
  return {
    eligible() {
      let readable = false
      for (const storage of stores) {
        try {
          if (storage().getItem(key) !== null) return false
          readable = true
        } catch { /* The other scope may still be available. */ }
      }
      return readable
    },
    record() {
      for (const storage of stores) {
        try {
          const target = storage()
          // Avoid relying on a write-only store for the next document.
          if (target.getItem(key) === null) target.setItem(key, '1')
          return
        } catch { /* Prefer this tab to another interruption on refresh. */ }
      }
    },
  }
}
