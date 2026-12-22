import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { Folha } from '@/componentes/Folha'
import { Icone } from '@/componentes/Icone'
import { CORES, favoritar, marcar, NOME_COR, type Cor, type DoCapitulo } from '@/dados/banco'
import { copiar } from '@/dados/compartilhar'
import { citar, referenciaDe } from '@/nucleo/citacao'
import type { Versiculo } from '@/nucleo/tipos'
import { codigoTrecho, trechoDe } from '@/nucleo/trecho'
import css from './Folhas.module.css'
import { noBloco } from './Texto'
import { anotarNoHistorico } from './usePosicao'
import { useDeOnde } from './VoltarAoJogo'

const NAO_GUARDOU = 'Não deu para guardar neste aparelho.'

/** O que fazer com os versículos escolhidos. Fica aberta enquanto a pessoa soma outros. */
export function Acoes({ l, c, versos, dados, aoFechar, aoAnotar }: { l: string; c: number; versos: Versiculo[]; dados: DoCapitulo; aoFechar: () => void; aoAnotar: () => void }) {
  const router = useRouter()
  const de = useDeOnde()
  const [ocupado, setOcupado] = useState(false)
  const cores = new Set(versos.map((x) => noBloco(x, (v) => dados.marcas.get(v))))
  const atual = cores.size === 1 ? [...cores][0] : undefined
  const favoritos = versos.every((x) => noBloco(x, (v) => dados.favoritos.has(v)))
  const varios = versos.length > 1
  /** Guarda no primeiro número do bloco; ao tirar, limpa todos. */
  const refs = (todos: boolean) => versos.flatMap((x) => Array.from({ length: todos ? (x.ate ?? x.v) - x.v + 1 : 1 }, (_, i) => ({ l, c, v: x.v + i })))

  const fazer = (f: () => Promise<string>) => async () => {
    if (ocupado) return
    setOcupado(true)
    const recado = await f()
    setOcupado(false)
    aoFechar()
    if (recado) avisar(recado)
  }
  const pintar = (cor: Cor) => fazer(async () => ((await (cor === atual ? marcar(refs(true), null) : marcar(refs(false), cor))) ? '' : NAO_GUARDOU))

  return (
    <Folha titulo={referenciaDe(l, c, versos)} modal={false} aoFechar={aoFechar} className={css.folha}>
      <div data-cobre className={css.acoes}>
        <div className={css.cores} role="group" aria-label="Marcar">
          {CORES.map((cor) => (
            <button key={cor} type="button" data-cor={cor} aria-pressed={cor === atual} onClick={pintar(cor)}>
              {cor === atual && <Icone nome="certo" tamanho={18} traco={3} />}
              {NOME_COR[cor]}
            </button>
          ))}
        </div>
        <div className={css.botoes}>
          <button
            type="button"
            aria-pressed={favoritos}
            onClick={fazer(async () => ((await favoritar(refs(favoritos), !favoritos)) ? (favoritos ? 'Saiu dos favoritos.' : 'Guardado nos favoritos.') : NAO_GUARDOU))}
          >
            <Icone nome="favorito" tamanho={22} cheio={favoritos} />
            Favoritar
          </button>
          <button type="button" onClick={aoAnotar}>
            <Icone nome="nota" tamanho={22} />
            Anotar
          </button>
          <button type="button" onClick={fazer(async () => ((await copiar(citar(l, c, versos))) ? (varios ? 'Versículos copiados.' : 'Versículo copiado.') : 'Não deu para copiar. Tente de novo.'))}>
            <Icone nome="copia" tamanho={22} />
            Copiar
          </button>
          <button
            type="button"
            onClick={() => {
              // Quem volta de lá encontra o versículo que escolheu.
              anotarNoHistorico(l, c, versos[0].v)
              router.push(`/compartilhar?ref=${codigoTrecho(trechoDe(l, c, versos))}${de ? `&de=${de}` : ''}`)
            }}
          >
            <Icone nome="envia" tamanho={22} />
            Compartilhar
          </button>
        </div>
        <Botao variante="texto" cheio className={css.limpar} onClick={aoFechar}>
          Limpar seleção
        </Botao>
      </div>
    </Folha>
  )
}
