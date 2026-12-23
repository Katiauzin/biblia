import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import bloqueios from '../../conteudo/bloqueios.json'
import dias from '../../conteudo/versiculos-do-dia.json'
import blivre from '@/conteudo/blivre.json'
import { infoLivro } from '@/nucleo/livros'
import { lerCodigo } from '@/nucleo/referencia'
import { acharVerso, textoDe } from '@/nucleo/texto'
import type { Livro } from '@/nucleo/tipos'

const abertos = new Map<string, Livro>()
function capitulo(l: string, c: number) {
  if (!abertos.has(l)) abertos.set(l, JSON.parse(readFileSync(`public/biblia/blivre/${blivre.versao}/${l}.json`, 'utf8')))
  return abertos.get(l)!.capitulos[c - 1]
}
const conta = (s: string, x: string) => s.split(x).length - 1

/** Tudo o que um programa consegue ver de errado em um código. Lista vazia: pode ser o versículo do dia. */
function falhas(cod: string): string[] {
  const ref = lerCodigo(cod)
  if (!ref) return ['não existe']
  const { l, c, v } = ref
  const cap = capitulo(l, c)
  const verso = acharVerso(cap, v)!
  const texto = textoDe(verso)
  const antes = cap.versos[cap.versos.indexOf(verso) - 1]
  const bloqueado = bloqueios.some((b) => {
    const de = lerCodigo(b.ref)!
    return b.valeEm.includes('dia') && de.l === l && de.c === c && v >= de.v && v <= (b.ate ?? de.v)
  })
  const regras: [string, boolean][] = [
    ['bloqueado', bloqueado],
    ['tem aviso', !!verso.aviso],
    ['vem unido a outro', !!verso.ate],
    ['curto', texto.length < 40],
    ['longo', texto.length > 200],
    ['começa no meio', !/^[“‘]?\p{Lu}/u.test(texto)],
    ['o anterior não terminou', !!antes && !/[.!?:][”’)]*$/.test(textoDe(antes))],
    ['não termina', !/[.!?][”’]*$/.test(texto)],
    ['aspas sem par', conta(texto, '“') !== conta(texto, '”') || conta(texto, '‘') !== conta(texto, '’')],
    ['a narração puxa o anterior', /^(E|Mas|Porém|Então|Logo)\s[^“]*“/u.test(texto)],
  ]
  return regras.filter(([, ruim]) => ruim).map(([nome]) => nome)
}

/** Passam em todas as regras de cima, mas a leitura com o contexto reprovou. Ficam aqui para não voltarem. */
const REPROVADOS_NA_LEITURA: Record<string, string> = {
  'SNG.2.12': 'nome de ave que virou gíria no Brasil: vira piada',
  'JHN.15.13': 'sozinho, elogia dar a própria vida; pode ser mal lido em um dia difícil',
  'JOB.42.2': 'não diz que Jó fala com Deus: parece falar com quem lê',
  '1KI.3.9': 'pedido de um rei para governar; sozinho não se sabe quem fala',
  'JER.9.23': 'só a metade que repreende; a que consola está no 24',
  'HAB.2.14': 'explica uma sentença anterior e fala do fim dos tempos',
  'PRO.17.17': 'nesta redação, parece que o irmão nasce para sofrer',
  '1TI.6.7': 'lembra enterro e depende do 6 e do 8 para consolar',
  // Estes quatro já foram o versículo do dia. Com a passagem em volta, no Fio do dia, não serviram.
  'PRO.31.9': 'a passagem manda dar vinho a quem está amargurado',
  'NAM.1.7': 'em volta, só furor e destruição',
  '2TH.3.16': 'mesma passagem de 2TH.3.13, com a ordem de se afastar de quem não obedece',
  'LUK.12.6': 'a passagem fala em ser lançado no inferno',
  'MRK.11.25': 'perdão com condição, seguido de ameaça no 26, que falta em parte dos manuscritos',
}

const livroDe = (cod: string) => cod.split('.')[0]
const quantos = (l: string) => dias.filter((d) => livroDe(d) === l).length

describe('versículos do dia', () => {
  it('são 90, sem repetir código nem texto', () => {
    expect(dias).toHaveLength(90)
    expect(new Set(dias).size).toBe(90)
    const textos = dias.map((d) => {
      const { l, c, v } = lerCodigo(d)!
      return textoDe(acharVerso(capitulo(l, c), v)!)
    })
    expect(new Set(textos).size).toBe(90)
  })

  it.each(dias)('%s se lê sozinho e pode aparecer', (d) => expect(falhas(d)).toEqual([]))

  it('nenhum dos reprovados na leitura voltou', () => {
    expect(dias.filter((d) => d in REPROVADOS_NA_LEITURA)).toEqual([])
  })

  it('variam os livros, com os dois testamentos em equilíbrio', () => {
    const antigos = dias.filter((d) => infoLivro(livroDe(d))!.testamento === 'AT').length
    expect(antigos).toBeGreaterThanOrEqual(40)
    expect(antigos).toBeLessThanOrEqual(50)
    expect(new Set(dias.map(livroDe)).size).toBeGreaterThanOrEqual(25)
    expect(quantos('PSA')).toBeLessThanOrEqual(18)
    expect(quantos('PRO')).toBeLessThanOrEqual(10)
  })

  it('nunca dois do mesmo livro seguidos, nem do último para o primeiro', () => {
    expect(dias.filter((d, i) => livroDe(d) === livroDe(dias[(i + 1) % dias.length]))).toEqual([])
  })

  // Sem isto, uma regra quebrada deixaria tudo passar.
  it.each([
    ['PSA.23.99', 'não existe'],
    ['JHN.8.7', 'bloqueado'],
    ['MRK.16.20', 'bloqueado'],
    ['ACT.15.34', 'bloqueado'],
    ['LUK.9.56', 'bloqueado'],
    ['ACT.2.38', 'tem aviso'],
    ['MRK.5.19', 'vem unido a outro'],
    ['PSA.23.1', 'curto'],
    ['1CO.13.2', 'longo'],
    ['PHP.4.7', 'começa no meio'],
    ['2CO.1.4', 'o anterior não terminou'],
    ['PHP.4.6', 'não termina'],
    ['MAT.11.30', 'aspas sem par'],
    ['LUK.12.15', 'a narração puxa o anterior'],
    ['LUK.18.27', 'a narração puxa o anterior'],
    ['JHN.8.12', 'a narração puxa o anterior'],
    ['MRK.9.24', 'a narração puxa o anterior'],
  ])('a regra pega %s: %s', (d, motivo) => expect(falhas(d)).toContain(motivo))
})
