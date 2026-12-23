'use client'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { banco, insistir } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { useAgora } from '../inicio/useAgora'
import { pedirCortina } from '../jogo/Cortina'
import { Capa as CapaDeCor } from '../decor/Capa'
import { CartaoDaPalavra } from '../palavra/CartaoDaPalavra'
import { CartaoDoDesafio } from '../quiz/CartaoDoDesafio'
import { Capa, TramaDaCapa, type DaCapa } from './Capa'
import css from './Jogar.module.css'
import { AMIGOS, DE_COR, PARTES, ultimosJogos, type ItemDeJogar } from './lista'

const CLARAS = ['acafrao', 'urucum', 'algodao']
const tinta = (cor: string) => ({ '--b': `var(--${cor})`, '--c': CLARAS.includes(cor) ? 'var(--jenipapo)' : '#fff' }) as CSSProperties

/** Fica entre uma visita e outra: na volta, os últimos jogos já aparecem junto com a tela. */
let jogados: ItemDeJogar[] | undefined
const lerJogados = async () => (jogados = ultimosJogos(await insistir(() => banco.partidas.orderBy('em').reverse().limit(300).toArray()).catch(() => [])))
const NENHUM: ItemDeJogar[] = []

/** O de hoje, depois os amigos, depois os jogos em partes pequenas. */
export function Jogar() {
  const agora = useAgora()
  const deNovo = useConsulta(lerJogados, [], NENHUM, jogados)
  return (
    <div className={css.jogar}>
      <header className={css.alto}>
        <h1>O que vamos jogar hoje?</h1>
        <p>Jogue quanto quiser. Aqui não tem vidas, espera nem anúncio.</p>
      </header>
      {/* Até saber se há jogos para repetir, nada aparece: eles entram no alto e tirariam o resto de baixo do dedo. */}
      <div className={css.resto} data-espera={deNovo === undefined}>
        {deNovo && deNovo.length > 0 && (
          <section className={css.deNovo} aria-labelledby="de-novo">
            <h2 id="de-novo">Jogar de novo</h2>
            <ul>
              {deNovo.map((j) => (
                <li key={j.id}>
                  <Link href={j.href} onClick={pedirCortina}>
                    <Capa de={j.id} />
                    {j.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className={css.hoje}>
          <CartaoDoDesafio hoje={agora} />
          <CartaoDaPalavra hoje={agora ?? undefined} />
        </div>
        <TramaDaCapa />
        <Parte titulo="Com amigos">
          {AMIGOS.map(({ id, ...j }) => (
            <Cartao key={id} de={id} {...j} />
          ))}
        </Parte>
        {PARTES.map((p) => (
          <Parte key={p.titulo} titulo={p.titulo}>
            {p.titulo === 'Versículos' && <Cartao {...DE_COR} capa={<CapaDeCor larga />} />}
            {p.jogos.map(({ id, ...j }) => (
              <Cartao key={id} de={id} {...j} />
            ))}
          </Parte>
        ))}
      </div>
    </div>
  )
}

const Parte = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className={css.parte} aria-label={titulo}>
    <h2>{titulo}</h2>
    <ul className={css.grade}>{children}</ul>
  </section>
)

const Cartao = ({ de, capa, href, nome, como, cor, largo }: Omit<ItemDeJogar, 'id'> & { de?: DaCapa; capa?: ReactNode; como?: string }) => (
  <li data-largo={largo}>
    <Link href={href} className={css.jogo} data-cor={cor} style={tinta(cor)} onClick={pedirCortina}>
      {capa}
      {de && largo !== 'sempre' && <Capa de={de} className={largo && css.estreita} />}
      {de && largo && <Capa de={de} larga className={largo === 'na-tela-larga' ? css.larga : ''} />}
      <span>
        {nome}
        {como && <small>{como}</small>}
      </span>
    </Link>
  </li>
)
