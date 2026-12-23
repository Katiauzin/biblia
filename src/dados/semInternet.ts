import { useSyncExternalStore } from 'react'
import { BASE, EXTRAS, type IdExtra, type IdVersao } from '@/nucleo/versoes'
import { lerAjustes, mudarAjustes } from './ajustes'
import { apagarAposentadas, apagarVersao, baixarTudo, livrosGuardados, temTextoAnterior, TOTAL_LIVROS, type FimDoDownload } from './biblia'

export interface SemInternet {
  /** `esperando`: aparelho em economia de dados, a pessoa decide. */
  estado: 'verificando' | 'esperando' | 'baixando' | FimDoDownload
  livros: number
  total: number
  /** O próprio app (telas, letras, busca) já está guardado. */
  app: boolean
  /** Chegou um texto corrigido, e a Bíblia inteira de antes continua no aparelho até ele ficar inteiro. */
  trocando: boolean
}

const COMECO: SemInternet = { estado: 'verificando', livros: 0, total: TOTAL_LIVROS, app: false, trocando: false }
let atuais: Partial<Record<IdVersao, SemInternet>> = {}
const ouvintes = new Set<() => void>()
const emCurso = new Map<IdVersao, { controle: AbortController; fim: Promise<void> }>()

function mudar(versao: IdVersao, parte: Partial<SemInternet>) {
  atuais = { ...atuais, [versao]: { ...(atuais[versao] ?? COMECO), ...parte } }
  ouvintes.forEach((f) => f())
}

const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

/** O que há de uma versão no aparelho. Sem dizer qual, é a principal, que desce sozinha. */
export const useSemInternet = (versao: IdVersao = BASE) =>
  useSyncExternalStore(
    assinar,
    () => atuais[versao] ?? COMECO,
    () => COMECO,
  )

/** O que dizer enquanto um texto corrigido chega. A pessoa que tinha a Bíblia inteira continua com ela, e não pode ler que tem "9 de 66 livros". */
export function recadoDaTroca({ trocando, estado, livros, total }: SemInternet): string | null {
  if (!trocando || estado === 'pronto' || estado === 'verificando') return null
  return `Chegou uma versão corrigida do texto da Bíblia: ${livros} de ${total} livros. ${estado === 'sem-espaco' ? 'Faltou espaço no aparelho para o resto. ' : ''}A de antes continua aqui, inteira, até a nova chegar.`
}

/** Verdade só quando tudo está no aparelho: o app e os 66 livros. */
export const tudoPronto = (s: SemInternet) => s.app && s.estado === 'pronto' && s.livros === s.total

/** A pessoa pediu ao aparelho para gastar menos internet. */
export const economia = () => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return Boolean(c?.saveData)
}

export function appGuardado() {
  if (!atuais[BASE]?.app) mudar(BASE, { app: true })
}

/** Olha quantos livros já estão aqui, sem baixar nada. O motivo de um download ter parado continua valendo. */
export async function verNoAparelho(versao: IdVersao) {
  if (emCurso.has(versao)) return
  const { size } = await livrosGuardados(versao)
  if (emCurso.has(versao)) return
  const antes = atuais[versao]?.estado ?? 'verificando'
  const parou = antes === 'verificando' || antes === 'pronto' ? 'parado' : antes
  mudar(versao, { estado: size === TOTAL_LIVROS ? 'pronto' : parou, livros: size })
}

export function iniciarDownload(pedido = false, versao: IdVersao = BASE): Promise<void> {
  // Quem chega no meio não começa outro, nem espera por este: ele segue por trás.
  if (emCurso.has(versao)) return Promise.resolve()
  const controle = new AbortController()
  const fim = baixar(versao, pedido, controle.signal).finally(() => emCurso.delete(versao))
  emCurso.set(versao, { controle, fim })
  return fim
}

async function baixar(versao: IdVersao, pedido: boolean, sinal: AbortSignal) {
  try {
    const { size } = await livrosGuardados(versao)
    mudar(versao, { trocando: size < TOTAL_LIVROS && (await temTextoAnterior(versao)) })
    if (size < TOTAL_LIVROS && economia() && !pedido) return mudar(versao, { estado: 'esperando', livros: size })
    if (size < TOTAL_LIVROS) mudar(versao, { estado: 'baixando', livros: size })
    const fim = await baixarTudo((livros) => mudar(versao, { livros }), sinal, versao)
    mudar(versao, { estado: fim, ...(fim === 'pronto' && { trocando: false }) })
  } catch {
    mudar(versao, { estado: 'indisponivel' })
  }
}

/** Ao abrir o app e quando a internet volta: primeiro a versão principal, depois a que a pessoa escolheu para ler. */
export async function baixarSozinho() {
  await apagarAposentadas()
  await iniciarDownload()
  const { versao } = lerAjustes()
  // Uma versão que a pessoa já tinha no aparelho também recebe o texto novo, mesmo sem ser a que ela usa agora.
  for (const { id } of EXTRAS) if (id === versao || (await temTextoAnterior(id))) await iniciarDownload(false, id)
}

export const pararDownload = (versao: IdVersao = BASE) => emCurso.get(versao)?.controle.abort()

/** Passa a ler e a buscar em outra versão. Ela desce para o aparelho enquanto a pessoa já lê. */
export function trocarVersao(versao: IdVersao) {
  mudarAjustes({ versao })
  if (versao !== BASE) void iniciarDownload(false, versao)
}

/** Tira do aparelho uma versão baixada. Se era a que a pessoa lia, a leitura volta para a principal. */
export async function apagarDoAparelho(versao: IdExtra): Promise<boolean> {
  if (lerAjustes().versao === versao) mudarAjustes({ versao: BASE })
  pararDownload(versao)
  await emCurso.get(versao)?.fim
  const deu = await apagarVersao(versao)
  mudar(versao, { estado: 'parado' })
  await verNoAparelho(versao)
  return deu
}
