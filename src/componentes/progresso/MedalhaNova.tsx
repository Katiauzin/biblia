'use client'
import { liveQuery } from 'dexie'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { banco } from '@/dados/banco'
import { lerFeitos, medalhasNovas } from '@/dados/progresso'
import { MEDALHAS } from '@/nucleo/progresso'
import { JOGOS } from '../jogar/lista'
import css from './MedalhaNova.module.css'
import { Pano } from './Pano'

/** Espera a tela da partida ou do fim do capítulo assentar, e junta o que chega em duas gravações seguidas. */
const RESPIRO = 700
const DURA = 7000
/** Tempo de ler o aviso. Depois dele, qualquer toque o fecha. */
const VISTO = 1500
const PANOS = 3

const emUso = (e: HTMLElement | null) => Boolean(e?.matches(':focus-within') || (matchMedia('(hover: hover)').matches && e?.matches(':hover')))

/**
 * Avisa, em qualquer tela, quando a pessoa ganha uma medalha. Fica no alto, porque embaixo estão os botões de seguir.
 * No meio de um jogo não aparece: as respostas do quiz não contam aqui, só a partida terminada.
 */
export function MedalhaNova() {
  const [novas, setNovas] = useState<string[]>([])
  const caixa = useRef<HTMLDivElement>(null)
  const rota = usePathname()
  const emJogo = JOGOS.some((j) => j.href === rota)

  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>
    const olhar = async () => {
      // Uma aba escondida não gasta o aviso, e uma folha aberta ficaria por cima dele.
      if (document.visibilityState === 'hidden') return
      if (document.querySelector('dialog:modal')) return marcar()
      const l = medalhasNovas(await lerFeitos())
      if (l.length) setNovas(l)
    }
    const marcar = () => {
      clearTimeout(espera)
      espera = setTimeout(() => void olhar().catch(() => {}), RESPIRO)
    }
    let primeira = true
    const vigia = liveQuery(() => Promise.all([banco.leituras, banco.partidas, banco.dias, banco.notas, banco.lidosNoPlano].map((t) => t.count()))).subscribe({
      next: () => {
        // Quem abre o app direto em um jogo espera a partida acabar.
        if (!primeira || !emJogo) marcar()
        primeira = false
      },
      error: () => {},
    })
    const voltou = () => !emJogo && marcar()
    document.addEventListener('visibilitychange', voltou)
    return () => {
      clearTimeout(espera)
      vigia.unsubscribe()
      document.removeEventListener('visibilitychange', voltou)
    }
  }, [emJogo])

  useEffect(() => {
    if (!novas.length) return
    let t: ReturnType<typeof setTimeout>
    const fechar = () => void (emUso(caixa.current) ? (t = setTimeout(fechar, 2000)) : setNovas([]))
    t = setTimeout(fechar, DURA)
    // Quem segue para outro capítulo ou joga de novo não leva o aviso junto: ele cobriria o título, o relógio e o botão de sair.
    const seguiu = () => setNovas([])
    const visto = setTimeout(() => addEventListener('click', seguiu), VISTO)
    return () => {
      clearTimeout(t)
      clearTimeout(visto)
      removeEventListener('click', seguiu)
    }
  }, [novas])

  const nome = MEDALHAS.find((m) => m.id === novas[0])?.nome
  return (
    <div className={css.alto} aria-live="polite">
      {nome && (
        <div key={novas.join()} ref={caixa} className={css.nova} onKeyDown={(e) => e.key === 'Escape' && setNovas([])}>
          <span className={css.panos}>
            {novas.slice(0, PANOS).map((id) => (
              <Pano key={id} id={id} />
            ))}
          </span>
          <p>
            {novas.length > 1 ? (
              <b>{novas.length} medalhas novas</b>
            ) : (
              <>
                Medalha nova
                <b>{nome}</b>
              </>
            )}
          </p>
          <Link href="/voce#medalhas" onClick={() => setNovas([])}>
            Ver
          </Link>
        </div>
      )}
    </div>
  )
}
