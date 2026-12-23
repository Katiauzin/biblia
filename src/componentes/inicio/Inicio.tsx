'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { banco } from '@/dados/banco'
import { porExtenso, saudacao } from '@/nucleo/calendario'
import { lerCodigo } from '@/nucleo/referencia'
import { lerTrecho } from '@/nucleo/trecho'
import { ConviteInstalar } from '../ConviteInstalar'
import { Icone } from '../Icone'
import { Marca } from '../Marca'
import { CartaoDoPlano } from '../planos/CartaoDoPlano'
import { Semana } from '../progresso/Semana'
import { CartaoDoDesafio } from '../quiz/CartaoDoDesafio'
import { CartaoDaTrilha } from '../trilha/CartaoDaTrilha'
import { resumirGuardados } from '../voce/contas'
import { ContinuarLendo } from './ContinuarLendo'
import css from './Inicio.module.css'
import { LivrosNoAparelho } from './LivrosNoAparelho'
import { Missoes } from './Missoes'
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
        <Missoes hoje={agora} />
        <CartaoDaTrilha />
        <CartaoDoDesafio hoje={agora} />
        <Semana hoje={agora} />
        <CartaoDoPlano hoje={agora} />
        <Guardados />
        <ConviteInstalar />
        <LivrosNoAparelho />
      </div>
    </div>
  )
}

/** Só o que as listas vão mostrar: um código estragado não conta. */
async function contarGuardados() {
  const [m, f, n] = await Promise.all([banco.marcacoes, banco.favoritos, banco.notas].map((t) => t.toCollection().primaryKeys())).catch(() => [[], [], []])
  return { marcacoes: m.filter(lerCodigo).length, favoritos: f.filter(lerCodigo).length, notas: n.filter(lerTrecho).length }
}

function Guardados() {
  const n = useLiveQuery(contarGuardados, [])
  const { texto, href } = n ? resumirGuardados(n) : { href: '/guardados' }
  return (
    <Link href={href} className={css.guardados}>
      <span>
        <b>Guardados</b>
        <span className="sub">{n && (texto || 'Marque um versículo e ele fica aqui')}</span>
      </span>
      <Icone nome="avanca" tamanho={20} />
    </Link>
  )
}
