'use client'
import { banco } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { porExtenso, saudacao } from '@/nucleo/calendario'
import { lerCodigo } from '@/nucleo/referencia'
import { lerTrecho } from '@/nucleo/trecho'
import { ConviteInstalar } from '../ConviteInstalar'
import { Marca } from '../Marca'
import { CartaoDoPlano } from '../planos/CartaoDoPlano'
import { Semana } from '../progresso/Semana'
import { CartaoDoDesafio } from '../quiz/CartaoDoDesafio'
import { CartaoDaTrilha } from '../trilha/CartaoDaTrilha'
import { resumirGuardados } from '../voce/contas'
import { ContinuarLendo } from './ContinuarLendo'
import css from './Inicio.module.css'
import { LinhaDoInicio } from './LinhaDoInicio'
import { LivrosNoAparelho } from './LivrosNoAparelho'
import { Missoes } from './Missoes'
import { useNova } from './retomar'
import { useAgora } from './useAgora'
import { VersiculoDoDia } from './VersiculoDoDia'

export function Inicio() {
  const agora = useAgora()
  const nova = useNova()
  return (
    <div className={css.inicio}>
      <header className={css.topo}>
        <h1 className="so">Início</h1>
        <Marca tamanho={40} />
        <p>
          <b>{agora && (nova ? 'Grão a Grão' : saudacao(agora))}</b>
          <span>{agora && (nova ? 'A Bíblia, lições e jogos, um pouco por dia' : porExtenso(agora))}</span>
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
const SEM_GUARDADOS = { marcacoes: 0, favoritos: 0, notas: 0 }
async function contarGuardados() {
  const [m, f, n] = await Promise.all([banco.marcacoes, banco.favoritos, banco.notas].map((t) => t.toCollection().primaryKeys())).catch(() => [[], [], []])
  return { marcacoes: m.filter(lerCodigo).length, favoritos: f.filter(lerCodigo).length, notas: n.filter(lerTrecho).length }
}

function Guardados() {
  const n = useConsulta(contarGuardados, [], SEM_GUARDADOS)
  const { texto, href } = n ? resumirGuardados(n) : { href: '/guardados' }
  return (
    <LinhaDoInicio href={href} titulo="Guardados" apoio={n && (texto || 'Marque um versículo e ele fica aqui')} />
  )
}
