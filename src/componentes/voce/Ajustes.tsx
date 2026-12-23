'use client'
import { useState } from 'react'
import { LETRA_MAX, LETRA_MIN, mudarAjustes, useAjustes } from '@/dados/ajustes'
import { tocar as som } from '@/dados/som'
import { limparNome, NOME_MAX } from '@/nucleo/sala'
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

/** O título é o da própria tela. */
export function Ajustes({ amostra }: { amostra: Versiculo[] }) {
  const a = useAjustes()
  return (
    <section className={`${geral.bloco} ${css.ajustes}`} aria-labelledby="ajustes">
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
      <div>
        <Chave
          rotulo="Sons"
          apoio="Nos jogos e na Trilha"
          ligada={a.sons}
          // Ao ligar, a pessoa já ouve um. Ao desligar, o que estiver tocando se cala.
          aoMudar={(sons) => {
            mudarAjustes({ sons })
            som('certo')
          }}
        />
      </div>
      <Escolha titulo="Velocidade da voz" opcoes={VOZES} valor={a.voz} aoMudar={(voz) => mudarAjustes({ voz })} />
      <div>
        <Escolha titulo="Animações" opcoes={ANIMACOES} valor={a.animacoes} aoMudar={(animacoes) => mudarAjustes({ animacoes })} />
        <p className={`sub ${css.nota}`}>Automático segue o que está escolhido no seu aparelho.</p>
      </div>
      <Apelido valor={a.apelido} />
    </section>
  )
}

const letras = new Intl.Segmenter('pt-BR')
const cortar = (s: string) => [...letras.segment(s)].slice(0, NOME_MAX).map((x) => x.segment).join('')

/** O nome guardado vai sem o espaço do fim. Enquanto a pessoa digita, o campo mostra o que ela escreveu. */
function Apelido({ valor }: { valor: string }) {
  const [texto, setTexto] = useState('')
  return (
    <div>
      <label htmlFor="apelido">Seu nome para jogar com amigos</label>
      <input
        id="apelido"
        className={css.nome}
        value={limparNome(texto) === valor ? texto : valor}
        autoComplete="nickname"
        autoCapitalize="words"
        enterKeyHint="done"
        aria-describedby="apelido-sobre"
        onChange={(e) => {
          const nome = cortar(e.target.value)
          setTexto(nome)
          mudarAjustes({ apelido: nome })
        }}
        onBlur={() => setTexto(valor)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <p id="apelido-sobre" className={`sub ${css.nota}`}>
        Pode ser um apelido. Só aparece para quem jogar com você pela internet.
      </p>
    </div>
  )
}
