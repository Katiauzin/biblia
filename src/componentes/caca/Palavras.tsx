import Link from 'next/link'
import type { Achada } from '@/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Icone } from '../Icone'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import type { Partida } from './aba'
import { corDaFita } from './Fita'
import css from './Palavras.module.css'

/** O que procurar. A achada vira o link para o trecho em que ela está na Bíblia. */
export function Palavras({ palavras, p, aoPedirDica }: { palavras: Achada[]; p: Partida; aoPedirDica: (w: Achada) => void }) {
  const endereco = useEnderecoDoTrecho()
  return (
    <ul className={css.palavras}>
      {palavras.map((w, i) => {
        const achada = p.achadas.includes(w.texto)
        const dica = p.dicas.includes(w.texto)
        const onde = nomeTrecho(lerTrecho(w.ref)!)
        return (
          <li key={w.texto} style={corDaFita(i)} className={achada ? css.achada : p.etapa === 'jogo' ? '' : css.mostrada}>
            {achada || p.etapa !== 'jogo' ? (
              <Link href={endereco(w.ref)} aria-label={`${w.texto}, ${onde}${achada ? ', achada' : ''}. Ler na Bíblia`}>
                <span className={css.nome}>
                  <span className={css.risco}>{w.texto}</span>
                  {achada && <Icone nome="certo" tamanho={18} traco={3.6} />}
                </span>{' '}
                <span className={css.onde}>{onde}</span>
              </Link>
            ) : (
              <>
                <span className={css.nome}>{w.texto}</span>
                <button type="button" onClick={() => aoPedirDica(w)} aria-label={dica ? `Vale 1. Ver de novo a dica de ${w.texto}` : `Dica de ${w.texto}`}>
                  {dica ? 'Vale 1' : 'Dica'}
                </button>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
