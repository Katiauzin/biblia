'use client'
import { LETRA_MAX, LETRA_MIN, mudarAjustes, useAjustes } from '@/dados/ajustes'
import type { Versiculo } from '@/nucleo/tipos'
import { Chave, Escolha } from '../Controles'
import css from './Ajustes.module.css'
import geral from './voce.module.css'

const TEMAS = [
  { valor: 'auto', nome: 'Automático' },
  { valor: 'claro', nome: 'Claro' },
  { valor: 'escuro', nome: 'Escuro' },
] as const
const VOZES = [
  { valor: 0.8, nome: 'Devagar' },
  { valor: 1, nome: 'Normal' },
  { valor: 1.25, nome: 'Rápida' },
] as const
const ANIMACOES = [
  { valor: 'auto', nome: 'Automático' },
  { valor: 'reduzir', nome: 'Reduzir' },
] as const

export function Ajustes({ amostra }: { amostra: Versiculo[] }) {
  const a = useAjustes()
  return (
    <section className={`${geral.bloco} ${css.ajustes}`} aria-labelledby="ajustes">
      <h2 id="ajustes">Ajustes</h2>
      <Escolha titulo="Tema" opcoes={TEMAS} valor={a.tema} aoMudar={(tema) => mudarAjustes({ tema })} />
      <div>
        <label htmlFor="letra">Tamanho da letra</label>
        <div className={css.regua}>
          <span aria-hidden="true">A</span>
          <input id="letra" type="range" min={LETRA_MIN} max={LETRA_MAX} value={a.letra} onChange={(e) => mudarAjustes({ letra: Number(e.target.value) })} />
          <span aria-hidden="true">A</span>
        </div>
        <figure className={css.amostra} data-corrido={a.corrido}>
          <blockquote>
            {amostra.map((v) => (
              <span key={v.v}>
                <sup>{v.v}</sup>
                {v.p.map((x, i) => (typeof x === 'string' ? x : 'a' in x ? <i key={i}>{x.a}</i> : null))}{' '}
              </span>
            ))}
          </blockquote>
          <figcaption className="sub">Salmo 121:1-2, como fica na leitura</figcaption>
        </figure>
      </div>
      <div>
        <Chave rotulo="Texto corrido" apoio="Versículos na mesma linha" ligada={a.corrido} aoMudar={(corrido) => mudarAjustes({ corrido })} />
        <Chave rotulo="Notas do tradutor" apoio="Sinais no texto que abrem as notas" ligada={a.notas} aoMudar={(notas) => mudarAjustes({ notas })} />
      </div>
      <Escolha titulo="Velocidade da voz" opcoes={VOZES} valor={a.voz} aoMudar={(voz) => mudarAjustes({ voz })} />
      <div>
        <Escolha titulo="Animações" opcoes={ANIMACOES} valor={a.animacoes} aoMudar={(animacoes) => mudarAjustes({ animacoes })} />
        <p className={`sub ${css.nota}`}>Automático segue o que está escolhido no seu aparelho.</p>
      </div>
    </section>
  )
}
