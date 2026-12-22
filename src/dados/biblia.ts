import blivre from '@/conteudo/blivre.json' with { type: 'json' }
import type { Capitulo, Livro, Traducao } from '@/nucleo/tipos'

export const TRADUCAO = blivre as Traducao
export const TOTAL_LIVROS = TRADUCAO.livros.length

const PREFIXO = `biblia-${TRADUCAO.id}-`
const CACHE = PREFIXO + TRADUCAO.versao
const BYTES = new Map(TRADUCAO.livros.map((l) => [l.id, l.bytes]))
const endereco = (id: string) => `/biblia/${TRADUCAO.id}/${TRADUCAO.versao}/${id}.json`

export class LivroIndisponivel extends Error {
  constructor(readonly livro: string) {
    super(`Livro ${livro} indisponível`)
    this.name = 'LivroIndisponivel'
  }
}

const temCache = () => typeof caches !== 'undefined'

async function abrirCache(): Promise<Cache | null> {
  try {
    return temCache() ? await caches.open(CACHE) : null
  } catch {
    return null
  }
}

/** Só aceita o arquivo inteiro. Uma página de erro ou um download cortado não passa. */
async function conferir(id: string, r: Response): Promise<{ livro: Livro; dados: ArrayBuffer } | null> {
  if (!r.ok) return null
  try {
    const dados = await r.arrayBuffer()
    if (dados.byteLength !== BYTES.get(id)) return null
    const livro = JSON.parse(new TextDecoder().decode(dados)) as Livro
    return livro.id === id ? { livro, dados } : null
  } catch {
    return null
  }
}

async function daRede(id: string, cache: Cache | null, sinal?: AbortSignal): Promise<Livro> {
  let r: Response
  try {
    r = await fetch(endereco(id), { signal: sinal })
  } catch (e) {
    if (sinal?.aborted) throw e
    throw new LivroIndisponivel(id)
  }
  const ok = await conferir(id, r)
  if (!ok) throw new LivroIndisponivel(id)
  if (cache) await cache.put(endereco(id), new Response(ok.dados, { headers: { 'Content-Type': 'application/json' } }))
  return ok.livro
}

const versoesAntigas = async () => (await caches.keys()).filter((nome) => nome.startsWith(PREFIXO) && nome !== CACHE)

/** Livro de uma versão anterior do texto. Serve até a nova chegar. */
async function deAntes(id: string): Promise<Livro | null> {
  if (!temCache()) return null
  try {
    for (const nome of await versoesAntigas()) {
      const c = await caches.open(nome)
      const chave = (await c.keys()).find((k) => k.url.endsWith(`/${id}.json`))
      const r = chave && (await c.match(chave))
      if (r) return (await r.json()) as Livro
    }
  } catch {}
  return null
}

/** A Bíblia inteira de uma versão anterior do texto ainda está no aparelho, e continua valendo até a nova chegar inteira. */
export async function temTextoAnterior(): Promise<boolean> {
  try {
    for (const nome of temCache() ? await versoesAntigas() : []) if ((await (await caches.open(nome)).keys()).length >= TOTAL_LIVROS) return true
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

async function buscar(id: string): Promise<Livro> {
  const cache = await abrirCache()
  const guardado = await cache?.match(endereco(id)).catch(() => undefined)
  if (guardado) {
    const ok = await conferir(id, guardado)
    if (ok) return ok.livro
    await cache!.delete(endereco(id)).catch(() => false)
  }
  const antigo = await deAntes(id)
  try {
    // Sem espaço para guardar? Ler continua funcionando.
    const pedido = daRede(id, cache).catch((e) => {
      if (e instanceof LivroIndisponivel || !cache) throw e
      return daRede(id, null)
    })
    return await comPrazo(id, pedido, antigo ? PRAZO_CURTO : PRAZO)
  } catch (e) {
    if (antigo) return antigo
    throw e
  }
}

/** Abre um livro: do aparelho, se já estiver guardado; se não, da internet. */
export function carregarLivro(id: string): Promise<Livro> {
  if (!BYTES.has(id)) return Promise.reject(new LivroIndisponivel(id))
  let p = memoria.get(id)
  if (!p) {
    p = buscar(id)
    memoria.set(id, p)
    p.catch(() => memoria.delete(id))
  }
  return p
}

export async function carregarCapitulo(l: string, c: number): Promise<Capitulo> {
  const cap = (await carregarLivro(l)).capitulos[c - 1]
  if (!cap) throw new LivroIndisponivel(`${l} ${c}`)
  return cap
}

/** Livros desta versão que já estão guardados e conferidos no aparelho. */
export async function livrosGuardados(): Promise<Set<string>> {
  const cache = await abrirCache()
  if (!cache) return new Set()
  const ids = new Set<string>()
  try {
    for (const k of await cache.keys()) {
      const id = /\/([A-Z0-9]{3})\.json$/.exec(new URL(k.url).pathname)?.[1]
      if (id && BYTES.has(id)) ids.add(id)
    }
  } catch {}
  return ids
}

export type FimDoDownload = 'pronto' | 'sem-internet' | 'sem-espaco' | 'indisponivel' | 'parado'

/** Guarda os livros que faltam. Pode parar e continuar depois: só baixa o que falta. */
export async function baixarTudo(aoAndar: (prontos: number) => void, sinal?: AbortSignal): Promise<FimDoDownload> {
  const cache = await abrirCache()
  if (!cache) return 'indisponivel'
  const tem = await livrosGuardados()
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
          await daRede(id, cache, sinal)
          tem.add(id)
          aoAndar(tem.size)
        } catch (e) {
          fim = sinal?.aborted ? 'parado' : e instanceof LivroIndisponivel ? 'sem-internet' : 'sem-espaco'
        }
      }
    }),
  )
  if (fim === 'pronto') await limparVersoesAntigas()
  return fim
}

async function limparVersoesAntigas() {
  for (const nome of await versoesAntigas()) await caches.delete(nome)
}

/** Só para testes: esquece o que está na memória. */
export const esquecer = () => memoria.clear()
