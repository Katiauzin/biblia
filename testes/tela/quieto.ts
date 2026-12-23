import type { Page } from '@playwright/test'

/** Espera as animações que têm fim. No meio de uma delas, a posição e o tamanho das coisas ainda não são os finais. */
export const quieto = (page: Page) =>
  page.evaluate(async () => {
    const comFim = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
    await Promise.allSettled(comFim.map((a) => a.finished))
  })
