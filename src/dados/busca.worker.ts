import { buscar, montarIndice, type Entrada } from '@/nucleo/busca'
import { LIVROS } from '@/nucleo/livros'
import { BASE, type IdVersao } from '@/nucleo/versoes'
import { carregarLivro, esquecer, livroDeAntes, livrosGuardados, temTextoAnterior } from './biblia'
import type { DaBusca, ParaBusca } from './busca'

/** Roda fora da tela: carrega os livros, monta o índice e responde às buscas sem travar o toque. */
const linha = self as unknown as { onmessage: (e: MessageEvent<ParaBusca>) => void; postMessage: (m: DaBusca) => void }

const PRAZO = 15_000
/** O que está pronto de uma versão. Só a que a pessoa usa ocupa a memória. */
const novo = (versao: IdVersao) => ({ versao, prontos: new Map<string, Entrada[]>(), indice: [] as Entrada[], preparo: null as Promise<void> | null, carregando: false })
let atual = novo(BASE)
let ultimo = 0

async function carregar(e: typeof atual, poupar: boolean) {
  e.carregando = true
  const { versao, prontos } = e
  const tem = await livrosGuardados(versao)
  // O texto mudou e o novo ainda não desceu: a busca usa o de antes, como a leitura.
  const antigo = poupar && tem.size < LIVROS.length && (await temTextoAnterior(versao))
  // Primeiro os que já estão no aparelho: se a internet travar, eles já entraram.
  const fila = LIVROS.map((l) => l.id)
    .filter((id) => !prontos.has(id) && (tem.has(id) || !poupar || antigo))
    .sort((a, b) => Number(tem.has(b)) - Number(tem.has(a)))
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let id = fila.shift(); id && e === atual; id = fila.shift()) {
        const livro = await Promise.race([(antigo && !tem.has(id) ? livroDeAntes(id, versao) : carregarLivro(id, versao)).catch(() => null), new Promise<'demorou'>((ok) => setTimeout(ok, PRAZO, 'demorou'))])
        if (livro === 'demorou') fila.length = 0
        else if (livro) {
          prontos.set(id, montarIndice(livro))
          linha.postMessage({ tipo: 'andamento', versao, livros: prontos.size })
        }
      }
    }),
  )
  // O texto já está no índice: não precisa ocupar a memória duas vezes.
  esquecer()
  e.indice = LIVROS.flatMap((l) => prontos.get(l.id) ?? [])
  e.carregando = false
  linha.postMessage({ tipo: 'preparada', versao, livros: prontos.size })
}

/** Chamar de novo tenta só os livros que não vieram. */
function preparar(e: typeof atual, poupar: boolean) {
  if (!e.preparo || (!e.carregando && e.prontos.size < LIVROS.length)) e.preparo = carregar(e, poupar)
  return e.preparo
}

linha.onmessage = async ({ data }) => {
  if (data.versao !== atual.versao) atual = novo(data.versao)
  const e = atual
  if (data.tipo === 'preparar') return void preparar(e, data.poupar)
  ultimo = data.id
  if (!e.indice.length) await (e.preparo ?? preparar(e, data.poupar))
  // Enquanto o índice ficava pronto, a pessoa pode ter digitado mais.
  if (data.id !== ultimo) return
  const antes = performance.now()
  const r = buscar(e.indice, data.texto, data.onde, data.ate)
  linha.postMessage({ tipo: 'resposta', versao: e.versao, id: data.id, ...r, livros: e.prontos.size, ms: performance.now() - antes })
}
