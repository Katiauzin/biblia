import { buscar, montarIndice, type Entrada } from '@/nucleo/busca'
import { LIVROS } from '@/nucleo/livros'
import { carregarLivro, esquecer, livrosGuardados } from './biblia'
import type { DaBusca, ParaBusca } from './busca'

/** Roda fora da tela: carrega os livros, monta o índice e responde às buscas sem travar o toque. */
const linha = self as unknown as { onmessage: (e: MessageEvent<ParaBusca>) => void; postMessage: (m: DaBusca) => void }

const PRAZO = 15_000
const prontos = new Map<string, Entrada[]>()
let indice: Entrada[] = []
let preparo: Promise<void> | null = null
let carregando = false
let ultimo = 0

async function carregar(poupar: boolean) {
  carregando = true
  const tem = await livrosGuardados()
  // Primeiro os que já estão no aparelho: se a internet travar, eles já entraram.
  const fila = LIVROS.map((l) => l.id)
    .filter((id) => !prontos.has(id) && (tem.has(id) || !poupar))
    .sort((a, b) => Number(tem.has(b)) - Number(tem.has(a)))
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let id = fila.shift(); id; id = fila.shift()) {
        const livro = await Promise.race([carregarLivro(id).catch(() => null), new Promise<'demorou'>((ok) => setTimeout(ok, PRAZO, 'demorou'))])
        if (livro === 'demorou') fila.length = 0
        else if (livro) {
          prontos.set(id, montarIndice(livro))
          linha.postMessage({ tipo: 'andamento', livros: prontos.size })
        }
      }
    }),
  )
  // O texto já está no índice: não precisa ocupar a memória duas vezes.
  esquecer()
  indice = LIVROS.flatMap((l) => prontos.get(l.id) ?? [])
  carregando = false
  linha.postMessage({ tipo: 'preparada', livros: prontos.size })
}

/** Chamar de novo tenta só os livros que não vieram. */
function preparar(poupar: boolean) {
  if (!preparo || (!carregando && prontos.size < LIVROS.length)) preparo = carregar(poupar)
  return preparo
}

linha.onmessage = async ({ data }) => {
  if (data.tipo === 'preparar') return void preparar(data.poupar)
  ultimo = data.id
  if (!indice.length) await (preparo ?? preparar(data.poupar))
  // Enquanto o índice ficava pronto, a pessoa pode ter digitado mais.
  if (data.id !== ultimo) return
  const antes = performance.now()
  const r = buscar(indice, data.texto, data.onde, data.ate)
  linha.postMessage({ tipo: 'resposta', id: data.id, ...r, livros: prontos.size, ms: performance.now() - antes })
}
