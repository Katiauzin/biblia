'use client'
import type { Table } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { banco } from '@/dados/banco'
import { porExtenso, saudacao } from '@/nucleo/calendario'
import { lerCodigo } from '@/nucleo/referencia'
import { ConviteInstalar } from '../ConviteInstalar'
import { Icone } from '../Icone'
import { Marca } from '../Marca'
import { ContinuarLendo } from './ContinuarLendo'
import css from './Inicio.module.css'
import { LivrosNoAparelho } from './LivrosNoAparelho'
import { useAgora } from './useAgora'
import { VersiculoDoDia } from './VersiculoDoDia'

export function Inicio() {
  const agora = useAgora()
  return (
    <div className={css.inicio}>
      <header className={css.topo}>
        <h1 className="so">Início</h1>
        <Marca tamanho={40} />
        <p>
          <b>{agora && saudacao(agora)}</b>
          <span>{agora && porExtenso(agora)}</span>
        </p>
      </header>
      <div className={css.dia}>
        <VersiculoDoDia hoje={agora} />
      </div>
      <div className={css.resto}>
        <ContinuarLendo />
        <Guardados />
        <ConviteInstalar />
        <LivrosNoAparelho />
      </div>
    </div>
  )
}

const contar = async (t: Table) => (await t.toCollection().primaryKeys()).filter((ref) => lerCodigo(ref)).length
const quantos = (n: number, um: string, varios: string) => (n ? [`${n} ${n === 1 ? um : varios}`] : [])

function Guardados() {
  const texto = useLiveQuery(async () => {
    const [m, f, n] = await Promise.all([banco.marcacoes, banco.favoritos, banco.notas].map((t) => contar(t))).catch(() => [0, 0, 0])
    const partes = [...quantos(m, 'marcação', 'marcações'), ...quantos(f, 'favorito', 'favoritos'), ...quantos(n, 'anotação', 'anotações')]
    return partes.length ? new Intl.ListFormat('pt-BR').format(partes) : 'Marque um versículo e ele fica aqui'
  }, [])
  return (
    <Link href="/guardados" className={css.guardados}>
      <span>
        <b>Guardados</b>
        <span className="sub">{texto}</span>
      </span>
      <Icone nome="avanca" tamanho={20} />
    </Link>
  )
}
