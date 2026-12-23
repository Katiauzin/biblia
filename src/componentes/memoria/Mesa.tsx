'use client'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type Ref } from 'react'
import { marcarVistos } from '@/dados/jogo'
import { tocar as som } from '@/dados/som'
import { tempoDeLer, virar } from '@/nucleo/memoria'
import { andarComSetas } from '../biblia/setas'
import { Botao } from '../Botao'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { Carta } from './Carta'
import { parDe, type Partida } from './Memoria'
import css from './Memoria.module.css'

/** Um segundo toque logo depois de abrir a carta é o mesmo toque, e não um pedido para fechar. */
const MESMO_TOQUE = 400
const frase = (id: string) => `${parDe(id).personagem}: ${parDe(id).acontecimento}.`

export function Mesa({ p, jogar, verResultado, h1 }: { p: Partida; jogar: (novo: Partida) => void; verResultado: () => void; h1: Ref<HTMLHeadingElement> }) {
  const [fala, setFala] = useState('')
  /** O par que aparece embaixo: o último achado, ou o que a pessoa tocou para ver de novo. */
  const [visto, setVisto] = useState<string>()
  const ultimo = useRef(0)
  const destaque = useRef<HTMLDivElement>(null)
  const endereco = useEnderecoDoTrecho()
  const total = p.cartas.length / 2
  const pronto = p.achados.length === total
  const erradas = p.abertas.length === 2

  const tocar = (i: number, e: MouseEvent) => {
    if (erradas && e.timeStamp - ultimo.current < MESMO_TOQUE) return
    ultimo.current = e.timeStamp
    const novo = virar(p, i)
    const { par, texto } = p.cartas[i]
    const disse = `Carta ${i + 1}: ${texto}.`
    const n = novo.achados.indexOf(par) + 1
    setVisto(n ? par : undefined)
    if (novo.achados !== p.achados) {
      setFala(`${disse} Formam um par. ${frase(par)}`)
      void marcarVistos('memoria', [par])
    } else if (n) setFala(`Par ${n}. ${frase(par)}`)
    else if (novo.abertas.includes(i)) setFala(novo.abertas.length === 2 ? `${disse} Não formam um par.` : disse)
    if (novo === p) return
    // Duas que não combinam não têm som: faz parte do jogo.
    som(novo.achados !== p.achados ? 'junta' : 'toque')
    jogar(novo)
  }

  // As duas que não combinam voltam sozinhas depois do tempo de ler.
  const segunda = erradas ? p.cartas[p.abertas[1]].texto : ''
  const voltar = useRef(() => {})
  useEffect(() => void (voltar.current = () => jogar({ ...p, abertas: [] })))
  useEffect(() => {
    if (!segunda) return
    const t = setTimeout(() => voltar.current(), tempoDeLer(segunda))
    return () => clearTimeout(t)
  }, [segunda])

  // Um instante depois, para o mesmo Enter que abriu a última carta não passar do fim.
  useEffect(() => {
    if (!pronto) return
    const t = setTimeout(() => destaque.current?.querySelector('button')?.focus({ preventScroll: true }), 700)
    return () => clearTimeout(t)
  }, [pronto])

  const par = visto && !pronto ? parDe(visto) : undefined
  const aviso = pronto ? 'fim' : (par?.id ?? p.abertas.length)
  return (
    <Campo
      cor="jenipapo"
      largura={1080}
      retorno={
        <div ref={destaque} className={css.destaque}>
          <div key={aviso} className={css.dentro}>
            <p>
              {pronto ? (
                `Pronto! Você achou os ${total} pares.`
              ) : par ? (
                <>
                  <strong>{par.personagem}</strong> {par.acontecimento}
                </>
              ) : (
                ['Vire duas cartas e junte cada pessoa ao que ela viveu.', 'Agora vire outra carta.', 'Estas duas não formam um par.'][p.abertas.length]
              )}
            </p>
            {pronto && <Botao onClick={verResultado}>Ver resultado</Botao>}
            {par && (
              <Botao variante="ler" href={endereco(par.ref)}>
                Ler na Bíblia
              </Botao>
            )}
          </div>
        </div>
      }
    >
      <Barra titulo="Memória">
        {p.jogadas} {p.jogadas === 1 ? 'jogada' : 'jogadas'}
      </Barra>
      <h1 ref={h1} tabIndex={-1} className={css.titulo}>
        Ache os {total} pares
      </h1>
      <ul className={`${css.mesa} ${pronto ? css.pronta : ''}`} onKeyDown={andarComSetas}>
        {p.cartas.map((c, i) => (
          <li key={i} style={{ '--n': i } as CSSProperties}>
            <Carta numero={i + 1} carta={c} par={p.achados.indexOf(c.par) + 1} aberta={p.abertas.includes(i)} errada={erradas && p.abertas.includes(i)} aoTocar={(e) => tocar(i, e)} />
          </li>
        ))}
      </ul>
      <p className="so" role="status">
        {fala}
      </p>
    </Campo>
  )
}
