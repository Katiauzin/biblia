'use client'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { hojeNoPlano, usarPlano, usePlanos, type Andamento } from '@/dados/planos'
import { diaCorrido } from '@/nucleo/calendario'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Tecido } from '../Tecido'
import css from './CartaoDoPlano.module.css'
import { Faixa } from './Faixa'
import { chegou, enderecoDoTrecho, FICHAS, nomeDoTrecho, quais } from './fichas'

/** A leitura de hoje do plano lido por último, no Início. Sem plano, um convite. */
export function CartaoDoPlano({ hoje }: { hoje: Date | null }) {
  const meus = usePlanos()
  if (!meus || !hoje) return <div className={css.espera} />
  const dia = diaCorrido(hoje)
  // Um plano já terminado só aparece quando não há outro para continuar.
  const a = meus.ativos.find((x) => !hojeNoPlano(x, dia).terminou) ?? meus.ativos[0]
  return a ? <EmAndamento a={a} dia={dia} /> : <Convite />
}

function EmAndamento({ a, dia }: { a: Andamento; dia: number }) {
  const { id, dias } = a.plano
  const h = hojeNoPlano(a, dia)
  const aoIr = () => usarPlano(id)
  return (
    <section className={css.cartao} style={{ '--b': `var(--${FICHAS[id].cor})` } as CSSProperties} aria-labelledby="plano">
      <Faixa plano={a.plano} lidos={a.lidos} faltam={h.faltam} className={css.faixa} />
      <div className={css.dentro}>
        <div>
          <h2 id="plano">{FICHAS[id].nome}</h2>
          <p>{h.terminou ? chegou(h) : `Dia ${h.dia} de ${dias.length}`}</p>
          {!h.terminou && (
            <p className={css.agora}>
              {h.feito && <Icone nome="certo" tamanho={20} traco={3.2} />}
              {h.feito ? 'Leitura de hoje feita' : `Hoje: ${quais(h.trechos)}`}
            </p>
          )}
        </div>
        {h.feito ? (
          <Botao variante="contorno" href="/planos" onClick={aoIr}>
            Ver o plano
          </Botao>
        ) : (
          <Botao variante="claro" href={enderecoDoTrecho(h.faltam[0])} onClick={aoIr}>
            Ler {nomeDoTrecho(h.faltam[0])}
          </Botao>
        )}
      </div>
    </section>
  )
}

/** Um pedaço de cada um dos três tecidos. */
const AMOSTRA = ['var(--pau)', 'var(--acafrao)', 'var(--anil)', 'var(--urucum)', 'var(--mate)', 'var(--acafrao)', 'var(--pau)']

const Convite = () => (
  <Link href="/planos" className={css.convite}>
    <Tecido pesos={[4, 2, 3, 2, 5, 1, 3]} cores={AMOSTRA} altura={52} className={css.amostra} />
    <span>
      <b>Planos de leitura</b>
      <span className="sub">A Bíblia em 1 ano ou uma parte dela em 30 ou 90 dias</span>
    </span>
    <Icone nome="avanca" tamanho={20} />
  </Link>
)
