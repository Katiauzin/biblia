import { infoLivro } from '@/nucleo/livros'
import { totalCapitulos, totalVersiculos } from '@/nucleo/referencia'

export type Endereco =
  | { tipo: 'ok'; l: string; c?: number; vs?: number[]; aviso?: string }
  | { tipo: 'erro'; l?: string; titulo: string; texto: string; acao: string }

const inteiro = (s: string) => (/^\d{1,4}$/.test(s) ? Number(s) : NaN)

/** "16", "2-4", "3,5-7". O que passa do fim do capítulo, como "30-40" ou "30-4:2", vai até o fim dele. Vazio quando não dá para entender. */
function lerVersiculos(s: string, total: number): number[] {
  const vs = new Set<number>()
  for (const parte of s.split(',')) {
    const [, de, ate = de, outroCapitulo] = /^(\d{1,4})(?:-(\d{1,4})([:.]\d{1,4})?)?$/.exec(parte) ?? []
    if (!(Number(de) >= 1 && Number(de) <= total)) return []
    const fim = outroCapitulo ? total : Math.min(total, Math.max(Number(de), Number(ate)))
    for (let v = Number(de); v <= fim; v++) vs.add(v)
  }
  return [...vs].sort((a, b) => a - b)
}

/** Lê o que enderecoLeitura monta. Versículo que não existe não impede a leitura: abre o capítulo e avisa. */
export function lerEndereco(l: string | null, c: string | null, v: string | null): Endereco {
  if (!l) return { tipo: 'erro', titulo: 'Qual livro você quer ler?', texto: 'O endereço não diz qual livro abrir. Escolha um dos 66 livros desta edição.', acao: 'Escolher um livro' }
  const info = infoLivro(l.toUpperCase())
  if (!info) return { tipo: 'erro', titulo: 'Não achamos esse livro', texto: 'O endereço pode ter vindo incompleto. Escolha um dos 66 livros desta edição.', acao: 'Escolher um livro' }
  const { id, nome, singular } = info
  if (!c) return { tipo: 'ok', l: id }
  const cap = inteiro(c)
  const caps = totalCapitulos(id)
  if (!(cap >= 1 && cap <= caps))
    return {
      tipo: 'erro',
      l: id,
      titulo: `${nome} tem ${caps} ${caps === 1 ? 'capítulo' : 'capítulos'}`,
      texto: cap > caps ? `O capítulo ${cap} não existe neste livro.` : 'O endereço não traz um número de capítulo que dê para abrir.',
      acao: 'Escolher outro capítulo',
    }
  if (!v) return { tipo: 'ok', l: id, c: cap }
  const total = totalVersiculos(id, cap)
  const vs = lerVersiculos(v, total)
  if (vs.length) return { tipo: 'ok', l: id, c: cap, vs }
  return { tipo: 'ok', l: id, c: cap, aviso: `${singular} ${cap} tem ${total} versículos.` }
}
