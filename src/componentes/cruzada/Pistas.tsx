'use client'
import { useState } from 'react'
import type { Montada } from '@/nucleo/cruzada'
import { naGrade } from '@/nucleo/jogos'
import { Icone } from '../Icone'
import { certa, pistaDe, type Partida } from './partida'
import css from './Pistas.module.css'

export const comMaiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1)
/** “3 horizontal, 5 letras” */
export const nomeDaPosta = (m: Montada, n: number) => `${m.palavras[n].numero} ${m.palavras[n].deitada ? 'horizontal' : 'vertical'}, ${m.palavras[n].casas.length} letras`

/**
 * Todas as pistas. Quem toca escolhe a palavra e escreve pelo teclado da tela.
 * Quem usa leitor de tela, ou só o teclado, encontra em cada pista um campo de escrever: ele não aparece, e a pista inteira mostra o foco.
 */
export function Pistas({ m, p, escolhida, aoEscolher, aoEscrever }: { m: Montada; p: Partida; escolhida: number; aoEscolher: (n: number, rolar?: boolean) => void; aoEscrever: (n: number, texto: string, antes: string) => void }) {
  return (
    <>
      {([true, false] as const).map((deitada) => (
        <section key={String(deitada)} className={css.parte}>
          <h2>{deitada ? 'Horizontais' : 'Verticais'}</h2>
          <ul>
            {m.palavras.map((w, n) => w.deitada === deitada && <Uma key={w.palavra} m={m} p={p} n={n} escolhida={n === escolhida} aoEscolher={aoEscolher} aoEscrever={aoEscrever} />)}
          </ul>
        </section>
      ))}
    </>
  )
}

function Uma({ m, p, n, escolhida, aoEscolher, aoEscrever }: { m: Montada; p: Partida; n: number; escolhida: boolean; aoEscolher: (n: number, rolar?: boolean) => void; aoEscrever: (n: number, texto: string, antes: string) => void }) {
  const { palavra, casas, numero } = m.palavras[n]
  const { pista } = pistaDe(palavra)
  const pronta = certa(m, p, n)
  const [texto, setTexto] = useState('')
  const letras = casas.map((k) => p.letras[k])
  return (
    <li className={css.pista} data-pronta={pronta} data-escolhida={escolhida && p.etapa === 'jogo'}>
      <button type="button" tabIndex={-1} aria-hidden="true" onMouseDown={(e) => e.preventDefault()} onClick={() => aoEscolher(n, true)}>
        <b>{numero}</b>
        <span>
          {pista}
          {pronta ? (
            <strong>
              {comMaiuscula(palavra)} <Icone nome="certo" tamanho={17} traco={3.6} />
            </strong>
          ) : (
            <small>{casas.length} letras</small>
          )}
        </span>
      </button>
      <input
        className="so"
        type="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="next"
        data-n={n}
        aria-label={`${nomeDaPosta(m, n)}${pronta ? ', certa' : ''}. ${pista}`}
        aria-describedby={pronta ? undefined : `tem-${n}`}
        readOnly={pronta}
        value={pronta ? naGrade(palavra) : texto}
        onFocus={() => aoEscolher(n)}
        onBlur={() => setTexto('')}
        onChange={(e) => {
          const novo = naGrade(e.target.value).slice(0, casas.length)
          setTexto(novo)
          aoEscrever(n, novo, texto)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          const outros = [...document.querySelectorAll<HTMLInputElement>('input[data-n]')]
          const i = outros.indexOf(e.currentTarget)
          ;[...outros.slice(i + 1), ...outros.slice(0, i)].find((x) => !x.readOnly)?.focus()
        }}
      />
      {!pronta && (
        <span id={`tem-${n}`} className="so">
          {letras.some(Boolean) ? `Já tem: ${letras.map((x) => x ?? 'vazia').join(', ')}.` : 'Ainda sem letras.'}
        </span>
      )}
    </li>
  )
}
