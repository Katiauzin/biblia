import Link from 'next/link'
import { banco } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { hojeNoPlano, usePlanos } from '@/dados/planos'
import { quantosDeCor } from '@/dados/rever'
import { diaCorrido } from '@/nucleo/calendario'
import { lerCodigo } from '@/nucleo/referencia'
import { lerTrecho } from '@/nucleo/trecho'
import { chegou, FICHAS } from '../planos/fichas'
import { resumirGuardados } from '../voce/contas'
import css from './Inicio.module.css'

/** Só o que as listas vão mostrar: um código estragado não conta. */
const SEM_GUARDADOS = { marcacoes: 0, favoritos: 0, notas: 0, decor: 0 }
async function contarGuardados() {
  const [m, f, n] = await Promise.all([banco.marcacoes, banco.favoritos, banco.notas].map((t) => t.toCollection().primaryKeys())).catch(() => [[], [], []])
  const r = await banco.rever.toArray().catch(() => [])
  return { marcacoes: m.filter(lerCodigo).length, favoritos: f.filter(lerCodigo).length, notas: n.filter(lerTrecho).length, decor: quantosDeCor(r) }
}

/** Planos e Guardados, lado a lado. Na primeira visita, só depois que a pessoa guarda alguma coisa. */
export function Atalhos({ hoje, nova }: { hoje: Date | null; nova: boolean }) {
  const n = useConsulta(contarGuardados, [], SEM_GUARDADOS)
  const planos = usePlanos()
  const guardados = n && resumirGuardados(n)
  if (nova && !guardados?.texto) return null
  const dia = hoje && diaCorrido(hoje)
  // Um plano já terminado só aparece quando não há outro para continuar.
  const lista = dia === null ? [] : (planos?.ativos ?? []).map((a) => ({ a, h: hojeNoPlano(a, dia) }))
  const plano = lista.find((x) => !x.h.terminou) ?? lista[0]
  return (
    <nav className={css.atalhos} aria-label="Atalhos">
      <Link href="/planos">
        <b>Planos de leitura</b>
        <span className="sub">{planos && (plano ? `${FICHAS[plano.a.plano.id].nome}: ${plano.h.terminou ? chegou(plano.h).toLowerCase() : `dia ${plano.h.dia}`}` : 'Um trecho por dia')}</span>
      </Link>
      <Link href={guardados?.href ?? '/guardados'}>
        <b>Guardados</b>
        <span className="sub">{guardados && (guardados.texto || 'O que você marcar fica aqui')}</span>
      </Link>
    </nav>
  )
}
