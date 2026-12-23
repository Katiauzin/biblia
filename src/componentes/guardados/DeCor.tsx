import Link from 'next/link'
import { naOrdem } from '@/dados/banco'
import { situacao } from '@/nucleo/decor'
import { formatar } from '@/nucleo/referencia'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Botao, BotaoIcone } from '../Botao'
import { Bordado } from '../decor/Bordado'
import { abrirTreino } from '../decor/treinos'
import { useVersos } from '../decor/useVersos'
import css from './Guardados.module.css'
import doItem from './Item.module.css'
import { Ordem } from './Partes'
import { tirar } from './tirar'
import type { DeCor as Item } from './useGuardados'

/** Os versículos que a pessoa guarda de cor. Tocar em um continua o treino dele. */
export function DeCor({ todos, ordem }: { todos: Item[]; ordem?: string }) {
  const itens = ordem ? [...todos].sort(naOrdem) : todos
  const texto = useVersos(itens)
  return (
    <>
      <div className={css.ajustes}>
        <Ordem lista="decor" ordem={ordem} />
      </div>
      <ul className={css.itens}>
        {itens.map((x) => {
          const ref = formatar(x.onde)
          const t = texto(x)
          return (
            <li key={x.item} className={doItem.item} data-item={x.item}>
              <div className={doItem.topo}>
                <h2>
                  <Link href={`/de-cor?ref=${x.ref}`} onClick={() => abrirTreino(x)}>
                    {ref}
                  </Link>
                </h2>
                <BotaoIcone className={doItem.apaga} rotulo={`Tirar ${ref} dos versículos de cor`} nome="apaga" onClick={(e) => void tirar(e, 'decor', x.item)} />
              </div>
              {t === '' ? <p className="sub">Este texto ainda não está no aparelho.</p> : <blockquote className={doItem.texto}>{t}</blockquote>}
              <div className={css.decor}>
                <Bordado pesos={pesosDasPalavras(t || ref)} feito={x.feito} altura={30} />
                <span>{situacao(x.feito)}</span>
              </div>
            </li>
          )
        })}
      </ul>
      <div className={css.recado}>
        <Botao variante="contorno" href="/de-cor">
          Escolher outro versículo
        </Botao>
      </div>
    </>
  )
}
