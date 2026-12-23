import { useSyncExternalStore } from 'react'
import { BackupInvalido, chaveNoBanco, diferencas, inverter, juntar, lerBackup, montarBackup, NADA, nomeDoArquivo, TABELAS, TAMANHO_MAX, type BackupLido, type Mudanca } from '@/nucleo/backup'
import type { Guardado } from '@/nucleo/guardados'
import { lerAjustes, mudarAjustes, PADRAO, type Ajustes } from './ajustes'
import { banco, insistir } from './banco'
import { anotarApagou } from './jogo'
import { soNaMemoria } from './naAba'
import { anunciarNivel, nivelAnunciado } from './nivel'
import { guardarMedalhas, medalhasGuardadas } from './progresso'
import { baixarSozinho } from './semInternet'
import { faltaContarDaTroca } from './versaoQueSaiu'

const retrato = () =>
  banco.transaction('r', banco.tables, async () => Object.fromEntries(await Promise.all(TABELAS.map(async (t) => [t, await banco.table(t).toArray()]))) as Guardado)
/** Tudo o que a pessoa guardou, em um retrato só. */
export const lerGuardado = () => insistir(retrato)

const CHAVE_ULTIMO = 'graoagrao.ultimoBackup'
const ouvintes = new Set<() => void>()
function anotarUltimo(quando: number | null) {
  try {
    if (quando) localStorage.setItem(CHAVE_ULTIMO, String(quando))
    else localStorage.removeItem(CHAVE_ULTIMO)
  } catch {}
  ouvintes.forEach((f) => f())
}
function lerUltimo(): number | null {
  try {
    return Number(localStorage.getItem(CHAVE_ULTIMO)) || null
  } catch {
    return null
  }
}
/** Quando saiu o último backup deste aparelho. */
export const useUltimoBackup = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    lerUltimo,
    () => null,
  )

/**
 * Entrega o arquivo de backup. Recebe os dados já lidos, porque o iPhone só abre o
 * compartilhamento logo depois do toque. No computador, baixar é mais direto.
 */
export async function guardarArquivo(g: Guardado): Promise<'enviado' | 'baixado' | 'cancelado'> {
  const agora = new Date()
  const arquivo = new File([JSON.stringify(montarBackup(g, lerAjustes(), agora, medalhasGuardadas()))], nomeDoArquivo(agora), { type: 'application/json' })
  const dados = { files: [arquivo] }
  if (navigator.canShare?.(dados) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share(dados)
      anotarUltimo(agora.getTime())
      return 'enviado'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado'
      // O Chrome do Android diz que aceita e depois recusa este tipo de arquivo. Segue para baixar.
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(arquivo)
  a.download = arquivo.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  anotarUltimo(agora.getTime())
  return 'baixado'
}

/** Abre e confere o arquivo. Não grava nada. Falha com BackupInvalido, que traz o motivo. */
export async function lerArquivo(f: File): Promise<BackupLido> {
  if (f.size > TAMANHO_MAX) throw new BackupInvalido('Este arquivo é grande demais para ser um backup do Grão a Grão.')
  const texto = await f.text().catch(() => {
    throw new BackupInvalido('Não foi possível abrir o arquivo. Se ele estiver na nuvem, baixe para o aparelho e tente de novo.')
  })
  return lerBackup(texto)
}

async function gravar(mudancas: Mudanca[]) {
  for (const t of TABELAS) {
    const daqui = mudancas.filter((m) => m.tabela === t)
    await banco.table(t).bulkPut(daqui.flatMap((m) => m.depois ?? []))
    await banco.table(t).bulkDelete(daqui.filter((m) => !m.depois).map((m) => chaveNoBanco(t, m.antes!)))
  }
}

export type Desfazer = () => Promise<void>
export const mesmosAjustes = (a: Ajustes, b: Ajustes) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Troca o que está no aparelho em uma gravação só: ou entra tudo, ou nada muda.
 * Devolve nulo quando já estava tudo assim: não há o que desfazer, e um Desfazer vazio tomaria o lugar do que ainda vale.
 */
async function trocar(calcular: (atual: Guardado) => Guardado, ajustes: Ajustes | null, medalhas: string[]): Promise<Desfazer | null> {
  const mudancas = await insistir(() =>
    banco.transaction('rw', banco.tables, async () => {
      const antes = await retrato()
      const m = diferencas(antes, calcular(antes))
      await gravar(m)
      return m
    }),
  )
  const ajustesDeAntes = lerAjustes()
  if (ajustes) {
    mudarAjustes(ajustes)
    // O backup pode trazer outra versão da Bíblia, e o texto dela precisa vir junto para ler sem internet.
    void baixarSozinho()
  }
  // Uma medalha das anotações continua com a pessoa mesmo que ela apague as anotações. Por isso a lista também vai e volta.
  const medalhasDeAntes = medalhasGuardadas()
  guardarMedalhas(medalhas)
  // Quem traz um backup já conhece os níveis dele: a conta recomeça calada, no nível em que a pessoa ficou.
  const nivelDeAntes = nivelAnunciado()
  anunciarNivel(null)
  if (!mudancas.length && mesmosAjustes(lerAjustes(), ajustesDeAntes) && medalhasGuardadas().join() === medalhasDeAntes.join()) return null
  return async () => {
    await insistir(() => banco.transaction('rw', banco.tables, async () => gravar(inverter(mudancas, await retrato()))))
    if (ajustes && mesmosAjustes(lerAjustes(), ajustes)) mudarAjustes(ajustesDeAntes)
    guardarMedalhas(medalhasDeAntes)
    anunciarNivel(nivelDeAntes)
  }
}

/** Os ajustes do backup só entram ao substituir, ou quando a pessoa ainda não mudou os deste aparelho. */
export async function importar(b: BackupLido, modo: 'juntar' | 'substituir'): Promise<Desfazer | null> {
  const desfazer = await trazer(b, modo)
  if (b.daQueSaiu) faltaContarDaTroca()
  return desfazer
}
async function trazer(b: BackupLido, modo: 'juntar' | 'substituir'): Promise<Desfazer | null> {
  if (modo === 'juntar') return trocar((atual) => juntar(atual, b.guardado).guardado, mesmosAjustes(lerAjustes(), PADRAO) ? b.ajustes : null, [...medalhasGuardadas(), ...(b.medalhas ?? [])])
  const desfazer = await trocar(() => b.guardado, b.ajustes, b.medalhas ?? [])
  if (!desfazer) return null
  const desanotar = anotarApagou()
  return () => desfazer().then(desanotar)
}

/**
 * O que não é da pessoa e fica: os avisos já vistos e o adiamento da instalação.
 * Os ajustes, as medalhas, a data do último backup e a hora em que tudo foi apagado têm o próprio jeito de mudar.
 */
const FICAM = ['pronto', 'convite', 'versaoQueSaiu', 'ajustes', 'medalhas', 'ultimoBackup', 'apagou'].map((x) => `graoagrao.${x}`)

/** Tira do aparelho e desta aba o que as telas guardam fora do banco: rascunhos, modo grupo e jogos pela metade. Devolve como trazer de volta, ou nulo se não havia nada. */
export function tirarDasTelas(): (() => void) | null {
  const tinha: [Pick<Storage, 'getItem' | 'setItem'>, string, string][] = []
  for (const onde of [() => localStorage, () => sessionStorage]) {
    try {
      const s = onde()
      const chaves = Array.from({ length: s.length }, (_, i) => s.key(i)!).filter((k) => k.startsWith('graoagrao.') && !FICAM.includes(k))
      for (const k of chaves) {
        tinha.push([s, k, s.getItem(k)!])
        s.removeItem(k)
      }
    } catch {
      // Bloqueado: não havia o que tirar.
    }
  }
  const memoria = [...soNaMemoria]
  soNaMemoria.clear()
  if (!tinha.length && !memoria.length) return null
  return () => {
    // O que a pessoa começou depois fica.
    for (const [s, k, v] of tinha) if (s.getItem(k) === null) s.setItem(k, v)
    for (const [k, v] of memoria) if (!soNaMemoria.has(k)) soNaMemoria.set(k, v)
  }
}

/** Tira do aparelho tudo o que é da pessoa. O texto da Bíblia continua guardado. Devolve nulo quando já não havia nada. */
export async function apagarTudo(): Promise<Desfazer | null> {
  const ultimo = lerUltimo()
  const desfazer = await trocar(() => NADA, PADRAO, [])
  anotarUltimo(null)
  const desanotar = anotarApagou()
  const devolver = tirarDasTelas()
  if (!desfazer && !devolver) return null
  return async () => {
    await desfazer?.()
    devolver?.()
    desanotar()
    anotarUltimo(ultimo)
  }
}
