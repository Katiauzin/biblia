import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { Folha } from '@/componentes/Folha'
import { Icone } from '@/componentes/Icone'
import { CORES, favoritar, marcar, NOME_COR, type Cor, type DoCapitulo } from '@/dados/banco'
import { copiar } from '@/dados/compartilhar'
import { citar, referenciaDe } from '@/nucleo/citacao'
import { codigo } from '@/nucleo/referencia'
import { textoDe } from '@/nucleo/texto'
import type { Versiculo } from '@/nucleo/tipos'
import { codigoTrecho, trechoDe } from '@/nucleo/trecho'
import { BASE, type IdVersao, infoVersao } from '@/nucleo/versoes'
import css from './Folhas.module.css'
import { noBloco } from './Texto'
import { anotarNoHistorico } from './usePosicao'
import { useDeOnde } from './VoltarAoJogo'

const NAO_GUARDOU = 'Não deu para guardar neste aparelho.'
const SO_NOTA = 'Nesta versão, este versículo está só na nota.'

/** O que fazer com os versículos escolhidos. Fica aberta enquanto a pessoa soma outros. */
export function Acoes({
  l,
  c,
  versao,
  versos,
  dados,
  aoFechar,
  aoAnotar,
  aoComparar,
}: {
  l: string
  c: number
  versao: IdVersao
  versos: Versiculo[]
  dados: DoCapitulo
  aoFechar: () => void
  aoAnotar: () => void
  aoComparar: () => void
}) {
  const router = useRouter()
  const de = useDeOnde()
  const [ocupado, setOcupado] = useState(false)
  const cores = new Set(versos.map((x) => noBloco(x, (v) => dados.marcas.get(v))))
  const atual = cores.size === 1 ? [...cores][0] : undefined
  const favoritos = versos.every((x) => noBloco(x, (v) => dados.favoritos.has(v)))
  const varios = versos.length > 1
  const temTexto = versos.some(textoDe)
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
      <div data-cobre="acoes" className={css.acoes}>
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
          <button type="button" onClick={fazer(async () => {
              if (!temTexto) return SO_NOTA
              return (await copiar(citar(l, c, versos, infoVersao(versao).nome))) ? (varios ? 'Versículos copiados.' : 'Versículo copiado.') : 'Não deu para copiar. Tente de novo.'
            })}>
            <Icone nome="copia" tamanho={22} />
            Copiar
          </button>
          <button
            type="button"
            onClick={() => {
              if (!temTexto) return avisar(SO_NOTA)
              // Quem volta de lá encontra o versículo que escolheu.
              anotarNoHistorico(l, c, versos[0].v)
              router.push(`/compartilhar?ref=${codigoTrecho(trechoDe(l, c, versos))}${versao === BASE ? '' : `&versao=${versao}`}${de ? `&de=${de}` : ''}`)
            }}
          >
            <Icone nome="envia" tamanho={22} />
            Compartilhar
          </button>
          {!varios && (
            <button
              type="button"
              onClick={() => {
                if (!temTexto) return avisar(SO_NOTA)
                anotarNoHistorico(l, c, versos[0].v)
                router.push(`/de-cor?ref=${codigo({ l, c, v: versos[0].v })}`)
              }}
            >
              <Icone nome="agulha" tamanho={22} />
              Guardar de cor
            </button>
          )}
          <button type="button" className={varios ? css.comparar : undefined} onClick={aoComparar}>
            <Icone nome="troca" tamanho={22} />
            Comparar versões
          </button>
          {varios && (
            <Botao variante="texto" className={css.limpar} onClick={aoFechar}>
              Limpar seleção
            </Botao>
          )}
        </div>
      </div>
    </Folha>
  )
}
