import base from '@/conteudo/onbv.json' with { type: 'json' }
import type { Capitulo, FichaExtra, Livro, Traducao } from '@/nucleo/tipos'
import { BASE, type IdExtra, IDS_VERSOES, type IdVersao } from '@/nucleo/versoes'

/** A Nova Bíblia Viva. Quem não diz a versão lê nela: os jogos, a Trilha e o versículo do dia foram conferidos nesse texto. */
export const TRADUCAO = base as Traducao
export const TOTAL_LIVROS = TRADUCAO.livros.length

/** Onde estão os livros de uma versão, e o tamanho de cada um. */
interface Fonte {
  id: IdVersao
  versao: string
  bytes: ReadonlyMap<string, number>
}
const PRINCIPAL: Fonte = { id: BASE, versao: TRADUCAO.versao, bytes: new Map(TRADUCAO.livros.map((l) => [l.id, l.bytes])) }
/** As fichas das outras não pesam na abertura do app: cada uma vem quando alguém precisa dela. */
const FICHAS: Record<IdExtra, () => Promise<{ default: FichaExtra }>> = {
  bpm: () => import('@/conteudo/bpm.json'),
}
const fontes = new Map<IdVersao, Promise<Fonte>>([[BASE, Promise.resolve(PRINCIPAL)]])
function fonteDe(id: IdVersao): Promise<Fonte> {
  const tem = fontes.get(id)
  if (tem) return tem
  // O aparelho ainda pode pedir uma versão que saiu do app: o Fio de hoje, por exemplo, guarda em qual foi feito.
  if (!(id in FICHAS)) return Promise.reject(new Error(`A versão ${id} não está no app`))
  const p = FICHAS[id as IdExtra]().then(({ default: f }) => ({ id, versao: f.versao, bytes: new Map(Object.entries(f.bytes)) }))
  fontes.set(id, p)
  p.catch(() => fontes.delete(id))
  return p
}

const prefixo = (id: IdVersao) => `biblia-${id}-`
const nomeDoCache = (f: Fonte) => prefixo(f.id) + f.versao
const endereco = (f: Fonte, id: string) => `/biblia/${f.id}/${f.versao}/${id}.json`

export class LivroIndisponivel extends Error {
  constructor(readonly livro: string) {
    super(`Livro ${livro} indisponível`)
    this.name = 'LivroIndisponivel'
  }
}

const temCache = () => typeof caches !== 'undefined'

async function abrirCache(f: Fonte): Promise<Cache | null> {
  try {
    return temCache() ? await caches.open(nomeDoCache(f)) : null
  } catch {
    return null
  }
}

/** Só aceita o arquivo inteiro. Uma página de erro ou um download cortado não passa. */
async function conferir(f: Fonte, id: string, r: Response): Promise<{ livro: Livro; dados: ArrayBuffer } | null> {
  if (!r.ok) return null
  try {
    const dados = await r.arrayBuffer()
    if (dados.byteLength !== f.bytes.get(id)) return null
    const livro = JSON.parse(new TextDecoder().decode(dados)) as Livro
    return livro.id === id ? { livro, dados } : null
  } catch {
    return null
  }
}

async function daRede(f: Fonte, id: string, cache: Cache | null, sinal?: AbortSignal): Promise<Livro> {
  let r: Response
  try {
    r = await fetch(endereco(f, id), { signal: sinal })
  } catch (e) {
    if (sinal?.aborted) throw e
    throw new LivroIndisponivel(id)
  }
  const ok = await conferir(f, id, r)
  if (!ok) throw new LivroIndisponivel(id)
  if (cache) await cache.put(endereco(f, id), new Response(ok.dados, { headers: { 'Content-Type': 'application/json' } }))
  return ok.livro
}

const versoesAntigas = async (f: Fonte) => (await caches.keys()).filter((nome) => nome.startsWith(prefixo(f.id)) && nome !== nomeDoCache(f))

/** Livro de uma versão anterior do texto. Serve até a nova chegar. */
async function deAntes(f: Fonte, id: string): Promise<Livro | null> {
  if (!temCache()) return null
  try {
    for (const nome of await versoesAntigas(f)) {
      const c = await caches.open(nome)
      const chave = (await c.keys()).find((k) => k.url.endsWith(`/${id}.json`))
      const r = chave && (await c.match(chave))
      if (r) return (await r.json()) as Livro
    }
  } catch {}
  return null
}

/** O livro do texto anterior, sem ir à internet. Nulo se não estiver no aparelho. */
export const livroDeAntes = async (id: string, versao: IdVersao) => deAntes(await fonteDe(versao), id)

const inteira = async (nome: string) => (await (await caches.open(nome)).keys()).length >= TOTAL_LIVROS

/** A Bíblia inteira de uma versão anterior do texto ainda está no aparelho, e continua valendo até a nova chegar inteira. */
export async function temTextoAnterior(versao: IdVersao = BASE): Promise<boolean> {
  try {
    for (const nome of temCache() ? await versoesAntigas(await fonteDe(versao)) : []) if (await inteira(nome)) return true
  } catch {}
  return false
}

/** Sinal fraco ou wi-fi que pede senha: o pedido sai e a resposta nunca vem. Menor que o prazo da busca, faria ela esperar livro por livro. */
const PRAZO = 15_000
/** Quem já tem o livro em uma versão anterior do texto não espera tanto para ler. */
const PRAZO_CURTO = 3000

/** Para de esperar, mas não corta o download: em uma internet lenta, ele termina por trás e fica guardado. */
function comPrazo(id: string, pedido: Promise<Livro>, prazo: number): Promise<Livro> {
  let t: ReturnType<typeof setTimeout>
  const fim = new Promise<never>((_, nao) => (t = setTimeout(() => nao(new LivroIndisponivel(id)), prazo)))
  return Promise.race([pedido, fim]).finally(() => clearTimeout(t))
}

const memoria = new Map<string, Promise<Livro>>()

async function buscar(versao: IdVersao, id: string): Promise<Livro> {
  const f = await fonteDe(versao).catch(() => null)
  if (!f?.bytes.has(id)) throw new LivroIndisponivel(id)
  const cache = await abrirCache(f)
  const guardado = await cache?.match(endereco(f, id)).catch(() => undefined)
  if (guardado) {
    const ok = await conferir(f, id, guardado)
    if (ok) return ok.livro
    await cache!.delete(endereco(f, id)).catch(() => false)
  }
  const antigo = await deAntes(f, id)
  try {
    // Sem espaço para guardar? Ler continua funcionando.
    const pedido = daRede(f, id, cache).catch((e) => {
      if (e instanceof LivroIndisponivel || !cache) throw e
      return daRede(f, id, null)
    })
    return await comPrazo(id, pedido, antigo ? PRAZO_CURTO : PRAZO)
  } catch (e) {
    if (antigo) return antigo
    throw e
  }
}

/** Abre um livro: do aparelho, se já estiver guardado; se não, da internet. */
export function carregarLivro(id: string, versao: IdVersao = BASE): Promise<Livro> {
  if (!PRINCIPAL.bytes.has(id)) return Promise.reject(new LivroIndisponivel(id))
  const chave = `${versao}/${id}`
  let p = memoria.get(chave)
  if (!p) {
    p = buscar(versao, id)
    memoria.set(chave, p)
    p.catch(() => memoria.delete(chave))
  }
  return p
}

export async function carregarCapitulo(l: string, c: number, versao: IdVersao = BASE): Promise<Capitulo> {
  const cap = (await carregarLivro(l, versao)).capitulos[c - 1]
  if (!cap) throw new LivroIndisponivel(`${l} ${c}`)
  return cap
}

/** Livros que já estão guardados e conferidos no aparelho. */
export async function livrosGuardados(versao: IdVersao = BASE): Promise<Set<string>> {
  const ids = new Set<string>()
  try {
    const f = await fonteDe(versao)
    // Perguntar por uma versão que a pessoa nunca abriu não cria um lugar vazio para ela.
    if (!temCache() || !(await caches.keys()).includes(nomeDoCache(f))) return ids
    const cache = await caches.open(nomeDoCache(f))
    for (const k of await cache.keys()) {
      const id = /\/([A-Z0-9]{3})\.json$/.exec(new URL(k.url).pathname)?.[1]
      if (id && f.bytes.has(id)) ids.add(id)
    }
  } catch {}
  return ids
}

export type FimDoDownload = 'pronto' | 'sem-internet' | 'sem-espaco' | 'indisponivel' | 'parado'

/** Guarda os livros que faltam. Pode parar e continuar depois: só baixa o que falta. */
async function baixarOsQueFaltam(f: Fonte, aoAndar: (prontos: number) => void, sinal?: AbortSignal): Promise<FimDoDownload> {
  const cache = await abrirCache(f)
  if (!cache) return 'indisponivel'
  const tem = await livrosGuardados(f.id)
  aoAndar(tem.size)
  const faltam = TRADUCAO.livros.map((l) => l.id).filter((id) => !tem.has(id))
  let fim: FimDoDownload = 'pronto'
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (fim === 'pronto') {
        if (sinal?.aborted) return void (fim = 'parado')
        const id = faltam.shift()
        if (!id) return
        try {
          await daRede(f, id, cache, sinal)
          tem.add(id)
          aoAndar(tem.size)
        } catch (e) {
          fim = sinal?.aborted ? 'parado' : e instanceof LivroIndisponivel ? 'sem-internet' : 'sem-espaco'
        }
      }
    }),
  )
  return fim
}

/** Guarda a versão inteira. Só então o texto anterior dela sai do aparelho. */
export async function baixarTudo(aoAndar: (prontos: number) => void, sinal?: AbortSignal, versao: IdVersao = BASE): Promise<FimDoDownload> {
  const f = await fonteDe(versao).catch(() => null)
  if (!f) return 'sem-internet'
  const fim = await baixarOsQueFaltam(f, aoAndar, sinal)
  if (fim === 'pronto') for (const nome of await versoesAntigas(f)) await caches.delete(nome)
  return fim
}

/** Tira do aparelho uma versão que a pessoa baixou. A principal fica: os jogos precisam dela sem internet. */
export async function apagarVersao(versao: IdExtra): Promise<boolean> {
  for (const chave of memoria.keys()) if (chave.startsWith(`${versao}/`)) memoria.delete(chave)
  try {
    for (const nome of await caches.keys()) if (nome.startsWith(prefixo(versao))) await caches.delete(nome)
    return true
  } catch {
    return false
  }
}

/** Os lugares das versões que saíram do app. */
const aposentadas = async () => (temCache() ? await caches.keys() : []).filter((nome) => nome.startsWith('biblia-') && !IDS_VERSOES.some((id) => nome.startsWith(prefixo(id))))

/** O aparelho guardou livros de uma versão que saiu do app. */
export const temAposentada = () =>
  aposentadas().then(
    (nomes) => nomes.length > 0,
    () => false,
  )

/**
 * Para o app novo, antes de assumir. Quem tinha a Bíblia inteira em uma versão que saiu recebe primeiro a principal inteira, e só
 * por isso ele espera: sem ela, falha. As cópias de antes ficam, porque o app antigo lê nelas até a pessoa atualizar.
 */
export async function trazerAntesDeAssumir(): Promise<void> {
  // Com o texto anterior da principal, o app novo já abre sem internet, e troca os livros depois.
  if (await temTextoAnterior()) return
  for (const nome of await aposentadas()) {
    if (!(await inteira(nome))) continue
    const fim = await baixarOsQueFaltam(PRINCIPAL, () => {})
    if (fim === 'pronto') return
    // O último espaço do aparelho é das anotações da pessoa, e não de meia Bíblia que o app antigo não usa.
    if (fim === 'sem-espaco') await caches.delete(nomeDoCache(PRINCIPAL))
    throw new Error(`A Bíblia não chegou inteira: ${fim}`)
  }
}

/** Uma versão que saiu do app não fica ocupando espaço no aparelho. Mas só sai quando a principal já está nele, inteira. */
export async function apagarAposentadas(): Promise<void> {
  if ((await livrosGuardados()).size < TOTAL_LIVROS) return
  try {
    for (const nome of await aposentadas()) await caches.delete(nome)
  } catch {}
}

/** Esquece o que está na memória. O que está guardado no aparelho fica. */
export const esquecer = () => memoria.clear()
