'use client'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { vigiarAjustes } from '@/dados/ajustes'
import { lembrarRota } from '@/dados/caminho'
// O navegador oferece a instalação uma vez só: a escuta precisa existir em qualquer tela.
import { abertoComoApp } from '@/dados/instalacao'
import { copiar } from '@/dados/compartilhar'
import { recuperarRascunhos } from '@/dados/rascunho'
import { appGuardado, baixarSozinho } from '@/dados/semInternet'
import { prepararSons } from '@/dados/som'
import { nomeTrecho } from '@/nucleo/trecho'
import { avisar } from './Avisos'
import { Novidades } from './progresso/Novidades'
import { contarDaTroca } from './versoes/contarDaTroca'

/** Fora do app por este tempo, voltar é abri-lo de novo. */
const OUTRA_ABERTURA = 60 * 60_000

/** Cuida do que roda por trás: ajustes, app sem internet, livros, versão nova, níveis e medalhas. Só desenha o aviso do que a pessoa acabou de ganhar. */
export function Guardiao() {
  useEffect(() => vigiarAjustes(), [])
  useEffect(() => prepararSons(), [])
  const rota = usePathname()
  useEffect(() => lembrarRota(rota), [rota])

  // A anotação que estava sendo escrita quando a página fechou de repente.
  useEffect(() => {
    void recuperarRascunhos(({ trecho, sobra, esquecer }) => {
      if (!sobra) return avisar('A anotação que você estava escrevendo foi guardada.')
      avisar(`O que você estava escrevendo em ${nomeTrecho(trecho)} não cabe junto com a anotação que já está lá. Copie para não perder.`, {
        rotulo: 'Copiar',
        fazer: async () => {
          const deu = await copiar(sobra)
          if (deu) esquecer()
          avisar(deu ? 'Texto copiado. Cole em um lugar seguro.' : 'Não deu para copiar. O texto continua guardado, e este aviso volta depois.')
        },
      })
    }).catch(() => {})
  }, [])

  useEffect(() => void contarDaTroca(), [])

  // Sem espaço, o aparelho apaga o que os sites guardaram. Pede para as anotações e os livros ficarem de fora disso.
  // Só no app instalado, onde o navegador responde sozinho, sem uma pergunta que a pessoa não entenderia.
  useEffect(() => {
    if (abertoComoApp()) void navigator.storage?.persist?.().catch(() => {})
  }, [])

  useEffect(() => {
    let vivo = true
    const livros = () => void baixarSozinho()
    // Espera a primeira tela ficar pronta para não disputar a internet com ela.
    const t = setTimeout(livros, 1500)
    addEventListener('online', livros)

    const sw = navigator.serviceWorker
    if (sw && process.env.NODE_ENV === 'production') {
      sw.register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          // Só por este aviso a pessoa recebe os consertos. Quem o fecha o vê de novo na próxima vez que abrir o app.
          const atualizar = () => {
            avisar('Atualizando o app')
            reg.waiting?.postMessage({ type: 'SKIP_WAITING' })
            // A troca espera a versão antiga terminar o que faz para esta tela, e às vezes não acaba. Abrir a tela de novo a solta.
            setTimeout(() => reg.waiting && location.reload(), 3000)
          }
          const pronto = () => vivo && avisar('Nova versão disponível', { rotulo: 'Atualizar', fazer: atualizar }, true)
          if (reg.waiting && sw.controller) pronto()
          const seguir = (novo = reg.installing) => novo?.addEventListener('statechange', () => novo.state === 'installed' && sw.controller && pronto())
          // O navegador pode ter achado a versão nova antes de esta tela ficar pronta.
          seguir()
          reg.addEventListener('updatefound', () => seguir())
          let saiu = Infinity
          const olhar = () => {
            if (document.visibilityState === 'hidden') return void (saiu = Date.now())
            if (reg.waiting && Date.now() - saiu > OUTRA_ABERTURA) pronto()
            void reg.update().catch(() => {})
          }
          document.addEventListener('visibilitychange', olhar)
        })
        .catch(() => {})
      // Ativo quer dizer que todos os arquivos do app já foram guardados.
      void sw.ready.then(() => vivo && appGuardado())
      let tinha = Boolean(sw.controller)
      let trocou = false
      sw.addEventListener('controllerchange', () => {
        if (trocou) return
        // Na primeira visita, a primeira troca é só a instalação.
        if (!tinha) return void (tinha = true)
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

  return <Novidades />
}
