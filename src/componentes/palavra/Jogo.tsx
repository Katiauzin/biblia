'use client'
import { useEffect, useRef, useState } from 'react'
import { tocar as som } from '@/dados/som'
import { porExtenso } from '@/nucleo/calendario'
import { naGrade } from '@/nucleo/jogos'
import { letrasConhecidas, PONTOS, PONTOS_TREINO, TENTATIVAS } from '@/nucleo/palavra'
import { Botao } from '../Botao'
import { useFocoNoTitulo } from '../caca/useFocoNoTitulo'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Retorno } from '../jogo/Retorno'
import { balancar } from '../ordem/gestos'
import { completa, descobriu, type Rodada } from './guardada'
import css from './Jogo.module.css'
import { apagar, escrever, tentar } from './partida'
import { Legenda, porEscrito, Tentativas } from './Retalhos'
import { Teclado, useTecladoDeVerdade } from './Teclado'

export const LARGURA = 760
/** O tempo de a última linha se costurar na tela antes de a resposta subir. */
const COSTURA = 1000

export function Jogo({ r, mudar, aoTerminar, aoSeguir }: { r: Rodada; mudar: (r: Rodada) => void; aoTerminar: (r: Rodada) => void; aoSeguir: () => void }) {
  const titulo = useFocoNoTitulo()
  const mesa = useRef<HTMLDivElement>(null)
  const [fala, setFala] = useState<{ texto: string; dito?: string; vez: number }>()
  /** A linha que acabou de ser conferida. */
  const [nova, setNova] = useState<number>()
  const acabou = completa(r)
  const treino = r.modo === 'treino'
  const palavra = naGrade(r.palavra)
  const n = r.tentativas.length

  const [retorno, setRetorno] = useState(acabou)
  useEffect(() => {
    if (!acabou) return
    const t = setTimeout(() => setRetorno(true), document.documentElement.dataset.calmo === 'true' ? 300 : COSTURA)
    return () => clearTimeout(t)
  }, [acabou])
  // Com o celular deitado, a resposta não fica presa embaixo: a página desce até ela.
  useEffect(() => {
    if (retorno && matchMedia('(max-height: 480px)').matches) scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
  }, [retorno])

  const falar = (texto: string, dito?: string) => setFala((x) => ({ texto, dito, vez: (x?.vez ?? 0) + 1 }))
  function letra(x: string) {
    const depois = escrever(r, x)
    if (depois === r) return
    falar('', [...depois.letras].join(' '))
    mudar(depois)
  }
  function tirar() {
    const depois = apagar(r)
    if (depois === r) return
    falar('', depois.letras ? [...depois.letras].join(' ') : 'Nenhuma letra.')
    mudar(depois)
  }
  function conferir() {
    // O segundo toque de um toque duplo chega com a linha seguinte ainda vazia.
    if (acabou || (!r.letras && n)) return
    const depois = tentar(r)
    if (typeof depois === 'string') {
      falar(depois)
      balancar(mesa.current?.querySelector('[data-vez="true"]'))
      return
    }
    setNova(n)
    som(!completa(depois) ? 'costura' : descobriu(depois) ? 'certo' : 'quase')
    const resta = TENTATIVAS - n - 1
    falar('', `${porEscrito(r.letras, palavra)}. ${completa(depois) ? '' : resta === 1 ? 'Falta 1 tentativa.' : `Faltam ${resta} tentativas.`}`)
    mudar(depois)
    if (completa(depois)) aoTerminar(depois)
  }
  useTecladoDeVerdade(!acabou || retorno, { letra, apagar: tirar, enter: retorno ? aoSeguir : conferir })

  const vale = treino ? PONTOS_TREINO : (PONTOS[n] ?? 0)
  return (
    <Campo
      cor="mate"
      largura={LARGURA}
      retorno={
        retorno && (
          <Retorno referencia={r.ref} acertou={descobriu(r)} seguir={{ nome: 'Ver resultado', aoTocar: aoSeguir }}>
            {descobriu(r) ? 'Isso! A palavra é' : 'A palavra era'} <b>{r.palavra}</b>. Ela está em
          </Retorno>
        )
      }
    >
      <Barra>
        {!acabou && (
          <>
            Vale {vale}
            <span className={css.largo}> pontos</span>
          </>
        )}
      </Barra>
      <div className={css.jogo} data-fim={retorno}>
        <div className={css.alto}>
          <h1 ref={titulo} tabIndex={-1}>
            {treino ? 'Mais uma palavra' : 'Palavra do dia'}
          </h1>
          <p>{treino ? 'Sem pressa, só para treinar' : porExtenso(new Date(r.em))}</p>
        </div>
        <div ref={mesa} className={css.mesa}>
          <Tentativas tentativas={r.tentativas} palavra={r.palavra} letras={r.letras} quantas={TENTATIVAS} nova={nova} />
        </div>
        {!retorno && (
          <div className={css.baixo} data-parado={acabou}>
            <Legenda />
            <p className={css.fala} data-aviso={Boolean(fala?.texto)}>
              {fala?.texto || (n || r.letras ? '' : 'Descubra a palavra de 5 letras.')}
            </p>
            <Teclado aoTocar={letra} aoApagar={tirar} conhecidas={letrasConhecidas(r.tentativas, palavra)} desligado={acabou} />
            <div className={css.conferir}>
              <Botao variante="claro" cheio onMouseDown={(e) => e.preventDefault()} onClick={conferir}>
                Conferir
              </Botao>
            </div>
          </div>
        )}
      </div>
      <p className="so" role="status">
        {fala && <span key={fala.vez}>{fala.dito ?? fala.texto}</span>}
      </p>
    </Campo>
  )
}
