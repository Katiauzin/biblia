/** Confere as lições da Trilha no texto importado. Uso: npx tsx scripts/conferir-trilha.ts [arquivo.json] */
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { miolo, palavrasDe } from '../src/nucleo/jogos'
import { normalizar } from '../src/nucleo/texto'
import { compararTrechos, lerTrecho } from '../src/nucleo/trecho'
import type { Licao, Passo, Unidade } from '../src/nucleo/trilha'
import { frases, problemaNaRef, problemasDaAfirmacao, problemasDaFala, temNome, textoDaRef } from './conferir-jogos'
import type { Achado } from './conferir-perguntas'

const diferentes = (l: readonly string[]) => new Set(l.map(normalizar)).size === l.length

function problemasDoPasso(p: Passo): (string | false | null)[] {
  switch (p.t) {
    case 'escolha':
      return [
        ...problemasDaAfirmacao({ ...p, texto: 'Ok.' }),
        !/^[\p{Lu}“].*\?$/u.test(p.pergunta) && 'a pergunta começa com maiúscula e termina com ?',
        p.pergunta.length > 130 && 'pergunta com mais de 130 letras',
        (p.alternativas.length < 3 || p.alternativas.length > 4 || !diferentes(p.alternativas)) && 'precisa de 3 ou 4 alternativas diferentes',
        p.alternativas.filter((a) => a === p.resposta).length !== 1 && 'a resposta precisa ser igual a uma alternativa',
        p.alternativas.some((a) => a.length > 60 || /[—–]/.test(a)) && 'alternativa com mais de 60 letras ou com travessão',
        /[—–]/.test(p.pergunta) && 'travessão na pergunta',
      ]
    case 'vf':
      return problemasDaAfirmacao(p)
    case 'disse':
      return problemasDaFala(p)
    case 'lacuna': {
      const ruim = problemaNaRef(p.ref, 1)
      if (ruim) return [ruim]
      const l = palavrasDe(textoDaRef(p.ref))
      return [
        miolo(l[p.i] ?? '') !== p.palavra && `a palavra ${p.i} é "${miolo(l[p.i] ?? '')}", e não "${p.palavra}"`,
        !diferentes([p.palavra, ...p.outras]) && 'precisa de 4 palavras diferentes',
        p.outras.some((o) => temNome(l.join(' '), o)) && 'uma das outras palavras já está no versículo',
        (l.length < 5 || l.length > 40) && 'versículo curto ou longo demais (5 a 40 palavras)',
      ]
    }
    case 'ordem':
      return [
        (p.eventos.length < 3 || p.eventos.length > 5) && 'precisa de 3 a 5 acontecimentos',
        ...p.eventos.flatMap((e, i) => {
          const [antes, t] = [p.eventos[i - 1] && lerTrecho(p.eventos[i - 1].ref), lerTrecho(e.ref)]
          return [
            problemaNaRef(e.ref),
            e.texto.length > 80 && `acontecimento ${i + 1} com mais de 80 letras`,
            /\b(antes|depois|primeir[oa]|por fim|em seguida|finalmente)\b/i.test(e.texto) && `acontecimento ${i + 1} entrega a ordem`,
            /[—–]/.test(e.texto) && 'travessão no texto',
            Boolean(antes && t && compararTrechos(antes, t) >= 0) && `acontecimento ${i + 1}: a referência não vem depois da anterior`,
          ]
        }),
      ]
    case 'pares':
      return [
        (p.pares.length < 3 || p.pares.length > 5) && 'precisa de 3 a 5 pares',
        (!diferentes(p.pares.map((x) => x.a)) || !diferentes(p.pares.map((x) => x.b))) && 'par repetido',
        p.pares.some((x) => x.a.length > 24 || x.b.length > 44 || /[—–]/.test(x.a + x.b)) && 'lado comprido (24 e 44 letras) ou com travessão',
        p.pares.some((x) => temNome(x.b, x.a)) && 'um lado do par entrega o outro',
        ...p.pares.map((x) => problemaNaRef(x.ref)),
      ]
  }
}
const refsDo = (p: Passo) => (p.t === 'ordem' ? p.eventos.map((e) => e.ref) : p.t === 'pares' ? p.pares.map((x) => x.ref) : [p.ref])

function problemasDaLicao(l: Licao): string[] {
  const t = lerTrecho(l.ref)
  const ruim = problemaNaRef(l.ref, 30)
  const dentro = (ref: string) => {
    const r = lerTrecho(ref)
    return Boolean(r && t && r.l === t.l && r.c === t.c && r.vs.length && r.vs.every((v) => t.vs.includes(v)))
  }
  const tipos = l.passos.map((p) => p.t)
  return [
    ruim,
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(l.id) || l.id.length > 20 ? 'id fora do padrão, até 20 letras' : null,
    l.titulo.length > 32 ? 'título com mais de 32 letras' : null,
    l.abertura.length > 220 || frases(l.abertura) < 1 || frases(l.abertura) > 2 ? 'a abertura precisa ter 1 ou 2 frases, até 220 letras' : null,
    /[—–]/.test(l.titulo + l.abertura) ? 'travessão no texto' : null,
    l.passos.length < 6 || l.passos.length > 7 ? 'precisa de 6 ou 7 exercícios' : null,
    new Set(tipos).size < 4 ? 'precisa de pelo menos 4 tipos de exercício' : null,
    tipos.some((x, i) => i > 1 && x === tipos[i - 1] && x === tipos[i - 2]) ? 'o mesmo tipo 3 vezes seguidas' : null,
    dentro(l.levar) && lerTrecho(l.levar)!.vs.length === 1 ? problemaNaRef(l.levar, 1) : 'o versículo para levar precisa ser um, e do trecho lido',
    ...l.passos.flatMap((p, i) => [...problemasDoPasso(p), ...refsDo(p).map((r) => !dentro(r) && `${r} não está no trecho lido`)].filter((m) => typeof m === 'string').map((m) => `exercício ${i + 1} (${p.t}): ${m}`)),
  ].filter((m) => m !== null)
}

export function conferirTrilha(unidades: Unidade[]): Achado[] {
  const erros: Achado[] = []
  const ids = unidades.flatMap((u) => [u.id, ...u.licoes.map((l) => l.id)])
  ids.forEach((id, i) => ids.indexOf(id) !== i && erros.push({ id, motivo: 'id repetido' }))
  for (const u of unidades) {
    if (u.titulo.length > 32 || u.resumo.length > 120 || /[—–]/.test(u.titulo + u.resumo)) erros.push({ id: u.id, motivo: 'título (32) ou resumo (120) comprido, ou com travessão' })
    if (u.licoes.length !== 5) erros.push({ id: u.id, motivo: 'precisa de 5 lições' })
    for (const l of u.licoes) erros.push(...problemasDaLicao(l).map((motivo) => ({ id: l.id, motivo })))
  }
  return erros
}

export const lerTrilha = (arquivo = 'conteudo/trilha.json') => (existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : []) as Unidade[]

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const u = lerTrilha(process.argv[2])
  const erros = conferirTrilha(u)
  for (const e of erros) console.log(`ERRO  ${e.id}: ${e.motivo}`)
  console.log(`${u.length} partes, ${u.flatMap((x) => x.licoes).length} lições, ${u.flatMap((x) => x.licoes.flatMap((l) => l.passos)).length} exercícios | ${erros.length} erros`)
  process.exitCode = erros.length ? 1 : 0
}
