import type { Page } from '@playwright/test'

/** Um aparelho lento: o banco só diz que gravou um segundo depois. */
export const bancoLento = (page: Page) =>
  page.addInitScript(() => {
    const p = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')!
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      ...p,
      set(this: IDBTransaction, f: ((e: Event) => void) | null) {
        p.set!.call(this, f && this.mode === 'readwrite' ? (e: Event) => setTimeout(() => f.call(this, e), 1000) : f)
      },
    })
  })
