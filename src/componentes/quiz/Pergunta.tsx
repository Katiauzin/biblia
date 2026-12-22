'use client'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Questao } from '@/nucleo/quiz'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Peca, Pecas, type Estado } from '../jogo/Pecas'
import { Urdume } from '../jogo/Urdume'
import css from './Pergunta.module.css'

const tamanho = (letras: number) => (letras < 46 ? 'curta' : letras <= 84 ? 'media' : 'longa')

/**
 * Uma pergunta e as alternativas. Monte com uma `key` por pergunta.
 * `toque` é o lugar que a pessoa escolheu. `revelada` mostra a certa: a pessoa respondeu ou o tempo acabou.
 */
export function Pergunta({ questao, toque, revelada, aoTocar }: { questao: Questao; toque?: number; revelada: boolean; aoTocar: (lugar: number) => void }) {
  const { pergunta, alternativas, certa } = questao
  const alto = useRef<HTMLHeadingElement>(null)
  const baixo = useRef<HTMLDivElement>(null)
  const antes = useRef<number[]>([])
  const medir = () => [alto, baixo].map((r) => r.current!.getBoundingClientRect().top)

  useEffect(() => {
    if (!revelada) alto.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir a pergunta: depois, quem recebe o foco é a explicação
  }, [])

  // A explicação sobe e empurra as alternativas. A tela rola até a certa aparecer inteira, e as peças deslizam em vez de pular.
  useLayoutEffect(() => {
    const topo = baixo.current!.querySelectorAll('button')[certa].getBoundingClientRect().top + scrollY - 12
    scrollTo({ top: revelada ? Math.min(topo, document.documentElement.scrollHeight - innerHeight) : 0, behavior: 'instant' })
    if (!revelada || !antes.current.length || document.documentElement.dataset.calmo === 'true') return
    const depois = medir()
    ;[alto, baixo].forEach((r, i) => r.current!.animate([{ transform: `translateY(${antes.current[i] - depois[i]}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }))
  }, [revelada, certa])

  const tocar = (lugar: number) => {
    antes.current = medir()
    aoTocar(lugar)
  }
  const tecla = useRef(tocar)
  useEffect(() => void (tecla.current = tocar))
  // Antes de a tela aparecer: a tecla vale desde o primeiro instante.
  useLayoutEffect(() => {
    if (revelada) return
    const f = (e: KeyboardEvent) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-4]$/.test(e.key)) tecla.current(Number(e.key) - 1)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [revelada])

  const estado = (i: number): Estado => (!revelada ? 'livre' : i === certa ? 'certa' : i === toque ? 'errada' : 'fora')
  return (
    <>
      <h1 ref={alto} tabIndex={-1} className={css.pergunta} data-tamanho={tamanho(pergunta.pergunta.length)}>
        {pergunta.pergunta}
      </h1>
      <Urdume pesos={pesosDasPalavras(pergunta.pergunta)} pronto={revelada} />
      <div ref={baixo} className={css.baixo}>
        <Pecas rotulo="Alternativas">
          {alternativas.map((a, i) => (
            <Peca
              key={a}
              className={css.peca}
              estado={estado(i)}
              selo={!revelada ? undefined : i === certa ? (toque === certa ? 'Certo' : 'Resposta') : i === toque ? 'Não foi essa' : undefined}
              tecla={i + 1}
              disabled={revelada}
              onClick={() => tocar(i)}
            >
              {a}
            </Peca>
          ))}
        </Pecas>
      </div>
    </>
  )
}
