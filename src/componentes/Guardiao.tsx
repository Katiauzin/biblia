'use client'
import { useEffect } from 'react'
import { vigiarAjustes } from '@/dados/ajustes'
// O navegador oferece a instalação uma vez só: a escuta precisa existir em qualquer tela.
import '@/dados/instalacao'
import { recuperarRascunho } from '@/dados/rascunho'
import { appGuardado, iniciarDownload } from '@/dados/semInternet'
import { avisar } from './Avisos'

/** Cuida do que roda por trás: ajustes, app sem internet, livros e versão nova. Não desenha nada. */
export function Guardiao() {
  useEffect(() => vigiarAjustes(), [])

  // A anotação que estava sendo escrita quando a página fechou de repente.
  useEffect(() => void recuperarRascunho().then((havia) => havia && avisar('A anotação que você estava escrevendo foi guardada.')), [])

  useEffect(() => {
    let vivo = true
    const livros = () => void iniciarDownload()
    // Espera a primeira tela ficar pronta para não disputar a internet com ela.
    const t = setTimeout(livros, 1500)
    addEventListener('online', livros)

    const sw = navigator.serviceWorker
    if (sw && process.env.NODE_ENV === 'production') {
      sw.register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          const pronto = () => vivo && avisar('Nova versão disponível', { rotulo: 'Atualizar', fazer: () => reg.waiting?.postMessage({ type: 'SKIP_WAITING' }) }, true)
          if (reg.waiting && sw.controller) pronto()
          reg.addEventListener('updatefound', () => {
            const novo = reg.installing
            novo?.addEventListener('statechange', () => novo.state === 'installed' && sw.controller && pronto())
          })
          const olhar = () => document.visibilityState === 'visible' && void reg.update().catch(() => {})
          document.addEventListener('visibilitychange', olhar)
        })
        .catch(() => {})
      // Ativo quer dizer que todos os arquivos do app já foram guardados.
      void sw.ready.then(() => vivo && appGuardado())
      const tinha = Boolean(sw.controller)
      let trocou = false
      sw.addEventListener('controllerchange', () => {
        if (!tinha || trocou) return
        trocou = true
        location.reload()
      })
    }
    return () => {
      vivo = false
      clearTimeout(t)
      removeEventListener('online', livros)
    }
  }, [])

  return null
}
