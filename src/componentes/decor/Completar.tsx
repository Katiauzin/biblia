'use client'
import { useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { faltas, primeirasLetras } from '@/nucleo/decor'
import { foraDeOrdem, miolo, palavrasDe } from '@/nucleo/jogos'
import soltos from '../ordem/Embaralhado.module.css'
import { balancar, useDesliza } from '../ordem/gestos'
import { Painel } from '../ordem/Painel'
import css from './decor.module.css'
import { Moldura, tamanho, type DoPasso } from './Moldura'
import { VerVersiculo } from './VerVersiculo'

interface Estado {
  /** As palavras que saíram do versículo, na ordem dele. */
  faltam: number[]
  /** As mesmas, como aparecem embaixo. */
  ordem: number[]
  postas: number
  /** Enganos no espaço da vez. */
  erros: number
}

/** Passo 1: três a cinco palavras saíram do versículo e voltam uma por uma. */
export function Completar({ chave, texto, referencia, barra, h1, feito, retorno, aoTerminar }: DoPasso & { aoTerminar: () => void }) {
  const total = palavrasDe(texto).length
  const novo = (): Estado => {
    const faltam = faltas(texto)
    return { faltam, ordem: foraDeOrdem(faltam), postas: 0, erros: 0 }
  }
  const confere = (x: unknown): x is Estado => {
    const e = x as Estado | null
    return Boolean(e && [e.faltam, e.ordem].every((l) => Array.isArray(l) && l.length === e.faltam.length && l.every((i) => i < total)) && e.postas <= e.faltam.length)
  }
  const [e, mudar] = useNaAba<Estado>(chave, novo, confere)
  const caixa = useRef<HTMLDivElement>(null)
  const marcar = useDesliza(caixa)
  const [disse, setDisse] = useState('')
  if (!e) return <Moldura {...{ barra, h1, texto, feito }} titulo="Complete o versículo" embaixo={null}>{null}</Moldura>

  const palavras = palavrasDe(texto).map(miolo)
  const { faltam, ordem, erros } = e
  const postas = retorno ? faltam.length : e.postas
  const vez = faltam[postas]
  const jaFoi = (n: number) => faltam.indexOf(n) < postas

  function tocar(n: number, ev: MouseEvent<HTMLButtonElement>) {
    // Duas palavras iguais servem uma no lugar da outra.
    if (palavras[n] !== palavras[vez]) {
      som('quase')
      balancar(ev.currentTarget)
      setDisse(`${palavras[n]} não entra aqui`)
      return mudar({ ...e!, erros: erros + 1 })
    }
    marcar()
    const acabou = postas + 1 === faltam.length
    som(acabou ? 'certo' : 'toque')
    setDisse(acabou ? '' : `${palavras[n]} entrou no lugar`)
    // Quem usa o teclado segue na próxima palavra solta: a que ele tocou sai do lugar.
    if (!ev.detail && !acabou) {
      const livres = ordem.filter((x) => x !== n && !jaFoi(x))
      const outra = livres.find((x) => ordem.indexOf(x) > ordem.indexOf(n)) ?? livres[0]
      requestAnimationFrame(() => caixa.current?.querySelector<HTMLElement>(`[data-livre="${outra}"]`)?.focus())
    }
    mudar({ ...e!, postas: postas + 1, erros: 0 })
    if (acabou) aoTerminar()
  }

  return (
    <Moldura
      {...{ barra, h1, texto, feito }}
      titulo={retorno ? 'O versículo está completo' : 'Complete o versículo'}
      embaixo={
        retorno ?? (
          <Painel acoes={<VerVersiculo texto={texto} referencia={referencia} />}>
            {erros >= 2 ? `A palavra é “${palavras[vez]}”. Ela está com uma borda.` : erros ? 'Ainda não é essa. Tente outra.' : 'Toque na palavra que entra no espaço marcado.'}
          </Painel>
        )
      }
    >
      <p className="so" role="status">
        {disse}
      </p>
      <div ref={caixa}>
        <p className={css.verso} style={{ '--tam': tamanho(texto) } as CSSProperties}>
          {primeirasLetras(texto).map((p, i) => {
            const lugar = faltam.indexOf(i)
            if (lugar < 0) return `${p.palavra} `
            const cheio = lugar < postas
            return (
              <span key={i}>
                <span className={css.junto}>
                  {p.antes}
                  <span className={css.vao} data-cheio={cheio} data-vez={lugar === postas}>
                    {!cheio && <span className="so">{lugar === postas ? '(espaço marcado)' : '(espaço)'}</span>}
                    <span className={css.palavra} data-d={cheio ? i : undefined} aria-hidden={!cheio}>
                      {palavras[i]}
                    </span>
                  </span>
                  {p.depois}
                </span>{' '}
              </span>
            )
          })}
        </p>
        <p className={css.ref}>{referencia}</p>
        {!retorno && (
          <div role="group" aria-label="Palavras" className={soltos.banco}>
            {ordem.map((n) =>
              jaFoi(n) ? (
                <span key={n} className={`${soltos.pedaco} ${soltos.saiu}`} aria-hidden="true">
                  {palavras[n]}
                </span>
              ) : (
                <button key={n} type="button" data-d={n} data-livre={n} data-dica={erros >= 2 && palavras[n] === palavras[vez]} className={`${soltos.pedaco} ${css.solta}`} onClick={(ev) => tocar(n, ev)}>
                  {palavras[n]}
                </button>
              ),
            )}
          </div>
        )}
      </div>
    </Moldura>
  )
}
