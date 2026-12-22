/// <reference lib="webworker" />
import { type PrecacheEntry, Serwist, type SerwistGlobalConfig } from 'serwist'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}
declare const self: ServiceWorkerGlobalScope

/**
 * Guarda o app (telas, código, letras, ícones). Os livros ficam por conta de src/dados/biblia.ts.
 * O `skipWaiting` só acontece quando a pessoa toca em "Atualizar".
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    cleanupOutdatedCaches: true,
    // /ler?l=JHN&c=3 usa sempre a mesma página guardada
    ignoreURLParametersMatching: [/.*/],
    cleanURLs: true,
    directoryIndex: 'index.html',
    plugins: [
      {
        // A resposta guardada traz o endereço sem os parâmetros, e o Next pode navegar para ele. Refeita, ela
        // fica com o endereço que a tela pediu, com o livro e o capítulo.
        cachedResponseWillBeUsed: async ({ cachedResponse, request }) =>
          cachedResponse && new URL(request.url).pathname.endsWith('.txt') ? new Response(cachedResponse.body, cachedResponse) : cachedResponse,
      },
    ],
  },
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [],
})

serwist.addEventListeners()
