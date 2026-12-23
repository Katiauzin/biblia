'use client'
import Link from 'next/link'
import sugestoes from '@/conteudo/sugestoes-de-cor.json'
import { useAjustes } from '@/dados/ajustes'
import { telaDeAntes } from '@/dados/caminho'
import { refDeCor, useRever } from '@/dados/rever'
import { situacao } from '@/nucleo/decor'
import { formatar, lerCodigo } from '@/nucleo/referencia'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { pedirCortina } from '../jogo/Cortina'
import { useTitulo } from '../ordem/useTitulo'
import { Bordado } from './Bordado'
import css from './Lista.module.css'
import { abrirTreino } from './treinos'
import { useVersos, type Pedido } from './useVersos'

const QUANTAS = 6
const NOVOS = 'Para começar'
type Item = Pedido & { item: string; feito: number }

/** Os versículos que a pessoa guarda, o mais recente primeiro, e seis para quem procura um. */
export function Lista({ perdido }: { /** O endereço pedia um versículo que não existe. */ perdido?: boolean }) {
  const { versao } = useAjustes()
  const revisoes = useRever()
  const h1 = useTitulo()
  const meus = (revisoes ?? [])
    .filter((r) => r.decor && r.item.startsWith('decor/') && lerCodigo(refDeCor(r.item)))
    .sort((a, b) => b.em - a.em)
    .map((r): Item => ({ item: r.item, ref: refDeCor(r.item), ...r.decor! }))
  const novos = revisoes ? sugestoes.filter((ref) => !meus.some((m) => m.ref === ref)).slice(0, QUANTAS).map((ref): Item => ({ item: ref, ref, versao, feito: 0 })) : []
  const texto = useVersos([...meus, ...novos])

  const parte = (titulo: string, itens: Item[]) => (
    <section aria-label={titulo}>
      <h2>{titulo}</h2>
      <ul className={css.itens}>
        {itens.map((x) => {
          const t = texto(x)
          return (
            <li key={x.item}>
              <Link
                href={`/de-cor?ref=${x.ref}`}
                onClick={() => {
                  if (titulo !== NOVOS) abrirTreino(x)
                  pedirCortina()
                }}
              >
                <Bordado pesos={pesosDasPalavras(t || formatar(lerCodigo(x.ref)!))} feito={x.feito} altura={34} />
                <span className={css.texto}>{t ?? '\u00a0'}</span>
                <span className={css.pe}>
                  <b>{formatar(lerCodigo(x.ref)!)}</b>
                  {titulo !== NOVOS && <span>{situacao(x.feito)}</span>}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )

  return (
    <Campo cor="jenipapo" largura={1080}>
      <Barra
        rotulo="Sair"
        aoSair={(e?: { preventDefault(): void }) => {
          const antes = telaDeAntes()
          if (!antes) return
          e?.preventDefault()
          history.go(-antes.passos)
        }}
      />
      <div className={css.lista}>
        <h1 ref={h1} tabIndex={-1}>
          Guardar de cor
        </h1>
        <p className={css.frase}>{perdido ? 'Não achamos o versículo desse endereço. Escolha um aqui.' : 'Um versículo de cada vez, em quatro passos curtos. Sem pressa e sem pontos.'}</p>
        {meus.length > 0 && parte('Seus versículos', meus)}
        {novos.length > 0 && parte(NOVOS, novos)}
        {revisoes && <p className={css.dica}>Quer outro? Na leitura, toque no versículo e depois em “Guardar de cor”.</p>}
      </div>
    </Campo>
  )
}
