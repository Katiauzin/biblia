import { useSyncExternalStore } from 'react'
import { useUltimoBackup } from './backup'
import { banco, insistir } from './banco'
import { useConsulta } from './consulta'

const DIA = 86_400_000
const CHAVE = 'graoagrao.copia'

/** O tamanho do que a pessoa tem no aparelho, e a hora da coisa mais nova. */
export interface Guardou {
  notas: number
  /** Dias com leitura, lição ou jogo. */
  dias: number
  mudou: number
}

/**
 * Vale lembrar de guardar uma cópia: com 10 anotações ou 30 dias e, depois de uma cópia, a cada 60 dias com coisa nova.
 * "Agora não" cala por 30 dias. Uma hora que ainda vai chegar é de um relógio errado, e não conta.
 */
export function convemCopiar({ notas, dias, mudou }: Guardou, ultima: number | null, adiado: number, agora: number): boolean {
  const faz = (quando: number) => (quando > agora ? Infinity : agora - quando)
  if ((notas < 10 && dias < 30) || faz(adiado) < 30 * DIA) return false
  return !ultima || ultima > agora || (faz(ultima) >= 60 * DIA && mudou > ultima)
}

const ouvintes = new Set<() => void>()
/** Para quando o aparelho não deixa guardar: vale até fechar o app. */
let naMemoria = 0
function lerAdiado() {
  try {
    return Number(localStorage.getItem(CHAVE)) || naMemoria
  } catch {
    return naMemoria
  }
}
export function adiarCopia() {
  naMemoria = Date.now()
  try {
    localStorage.setItem(CHAVE, String(naMemoria))
  } catch {}
  ouvintes.forEach((f) => f())
}
const useAdiado = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    lerAdiado,
    () => 0,
  )

async function contar(): Promise<Guardou> {
  const [notas, dias, ...novas] = await insistir(() =>
    Promise.all([banco.notas.count(), banco.dias.count(), ...[banco.notas, banco.marcacoes, banco.favoritos].map((t) => t.orderBy('em').last()), banco.dias.orderBy('dia').last()]),
  )
  return { notas, dias, mudou: Math.max(0, ...novas.map((x) => x?.em ?? 0)) }
}

/** Se hoje o Início lembra a pessoa de guardar uma cópia. */
export function useConvemCopiar(): boolean {
  const ultima = useUltimoBackup()
  const adiado = useAdiado()
  return Boolean(useConsulta(() => contar().then((g) => convemCopiar(g, ultima, adiado, Date.now()), () => false), [ultima, adiado], false))
}
