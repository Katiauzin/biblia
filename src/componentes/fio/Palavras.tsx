import { useId, type MouseEvent } from 'react'
import { palavrasDe } from '@/nucleo/jogos'
import css from './Palavras.module.css'
import { partesDe, tocar, type Escolha } from './regras'

/**
 * O versículo com as palavras tocáveis. O toque vale para a palavra mais perto: não é preciso acertar um "e".
 * Quem usa o teclado ou o leitor de tela ouve o texto corrido e escolhe em uma lista, que aparece quando recebe o foco.
 */
export function Palavras({ texto, tamanho, escolha, aoEscolher }: { texto: string; tamanho: string; escolha?: Escolha; aoEscolher: (e: Escolha | undefined) => void }) {
  const nome = useId()
  const palavras = palavrasDe(texto)
  const partes = partesDe(texto)

  const tocou = (e: MouseEvent<HTMLElement>) => {
    let perto = { i: -1, d: Infinity }
    for (const p of e.currentTarget.querySelectorAll<HTMLElement>('[data-p]'))
      for (const r of p.getClientRects()) {
        // Sair da linha pesa mais do que sair da palavra: entre duas linhas, vale a que está debaixo do dedo.
        const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), 3 * Math.max(r.top - e.clientY, 0, e.clientY - r.bottom))
        if (d < perto.d) perto = { i: Number(p.dataset.p), d }
      }
    if (perto.i >= 0) aoEscolher(tocar(escolha, perto.i))
  }

  const fazer = (de: number, ate: number) =>
    palavras.slice(de, ate + 1).map((p, i) => (
      <span key={de + i}>
        <span data-p={de + i}>{p}</span>
        {de + i < ate && ' '}
      </span>
    ))
  const fim = palavras.length - 1
  return (
    <>
      <blockquote className={css.versiculo} data-tamanho={tamanho}>
        <p className="so">{texto}</p>
        <p className={css.palavras} aria-hidden="true" onClick={tocou}>
          {escolha ? (
            <>
              {fazer(0, escolha.de - 1)} <mark data-aberta={escolha.aberta}>{fazer(escolha.de, escolha.ate)}</mark> {fazer(escolha.ate + 1, fim)}
            </>
          ) : (
            fazer(0, fim)
          )}
        </p>
      </blockquote>
      <div className={css.lista}>
        <fieldset>
          <legend>Escolher uma parte</legend>
          <label>
            <input type="radio" name={nome} checked={!escolha} onChange={() => aoEscolher(undefined)} />
            <span>O versículo inteiro</span>
          </label>
          {partes.length > 1 &&
            partes.map(({ de, ate }) => (
              <label key={de}>
                <input type="radio" name={nome} checked={escolha?.de === de && escolha.ate === ate} onChange={() => aoEscolher({ de, ate })} />
                <span>{palavras.slice(de, ate + 1).join(' ')}</span>
              </label>
            ))}
        </fieldset>
      </div>
    </>
  )
}
