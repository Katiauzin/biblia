'use client'
import type { Ref } from 'react'
import { useConsulta } from '@/dados/consulta'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { useAoDeixar } from '../quem/toques'
import { Costura, linhas } from './Costura'
import type { Partida } from './partida'
import css from './rever.module.css'
import { Tela } from './Tela'
import { versosDe } from './versos'

/** Os de hoje foram revistos: os versículos deles, para ler com calma. */
export function Fim({ p, esquecer, h1 }: { p: Partida; esquecer: () => void; h1: Ref<HTMLHeadingElement> }) {
  useAoDeixar(esquecer)
  const endereco = useEnderecoDoTrecho()
  const guardou = p.guardou !== false
  const versos = useConsulta(() => versosDe(p.pontos.map((x) => x.r)), [], [])
  return (
    <Tela cor="jenipapo">
      <Costura cores={linhas(p.pontos.length)} firme />
      <div className={css.dentro}>
        <h1 ref={h1} tabIndex={-1}>
          Costura reforçada
        </h1>
        <p>Você reviu tudo o que tinha para hoje.{guardou && ' Já valeu como o jogo do dia.'}</p>
        {!guardou && <p role="alert">Este aparelho não deixou guardar o dia de hoje.</p>}
        {versos && versos.length > 0 && (
          <section className={css.versos} aria-labelledby="versos">
            <h2 id="versos">{versos.length === 1 ? 'O versículo' : 'Os versículos'}</h2>
            <ul>
              {versos.map((v) => (
                <li key={v.ref}>
                  {v.texto && <blockquote>{v.texto}</blockquote>}
                  <Botao variante="contorno" href={endereco(v.ref)}>
                    Ler {nomeTrecho(lerTrecho(v.ref)!)}
                  </Botao>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Botao variante="claro" cheio href="/">
          Voltar ao Início
        </Botao>
      </div>
    </Tela>
  )
}
