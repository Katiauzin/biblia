import { describe, expect, it } from 'vitest'
import { certa, confere, contas, cheia, faltam, novaPartida, PISTAS, por, presa, revelar, type Partida } from '@/componentes/cruzada/partida'
import { comSemente, embaralhar } from '@/nucleo/acaso'
import { casasDa, LADO, ler, montarCruzada, pontosDaCruzada, QUANTAS, type Posta } from '@/nucleo/cruzada'
import { naGrade } from '@/nucleo/jogos'
import { lerTrecho } from '@/nucleo/trecho'

/** Lê a grade como quem olha para ela: todas as sequências de 2 letras ou mais, em cada linha e em cada coluna. */
function lidas(postas: Posta[]) {
  const letra = new Map<number, string>()
  for (const p of postas)
    casasDa(p).forEach((k, i) => {
      const x = naGrade(p.palavra)[i]
      expect(letra.get(k) ?? x, 'letras diferentes na mesma casa').toBe(x)
      letra.set(k, x)
    })
  const achadas: string[] = []
  for (const deitada of [true, false])
    for (let a = 0; a < LADO; a++) {
      const linha = Array.from({ length: LADO }, (_, b) => letra.get(deitada ? a * LADO + b : b * LADO + a) ?? ' ').join('')
      achadas.push(...linha.split(/ +/).filter((x) => x.length > 1))
    }
  return achadas.sort()
}
/** Quantas palavras se alcançam a partir da primeira, passando pelos cruzamentos. */
function ligadas(postas: Posta[]) {
  const casas = postas.map((p) => new Set(casasDa(p)))
  const vistas = new Set([0])
  for (const n of vistas) casas.forEach((c, i) => [...c].some((k) => casas[n].has(k)) && vistas.add(i))
  return vistas.size
}
function conferir(postas: Posta[], quantas = QUANTAS) {
  expect(postas).toHaveLength(quantas)
  for (const p of postas) {
    expect(p.l).toBeGreaterThanOrEqual(0)
    expect(p.c).toBeGreaterThanOrEqual(0)
    expect((p.deitada ? p.c : p.l) + naGrade(p.palavra).length).toBeLessThanOrEqual(LADO)
  }
  // Nenhuma palavra que ninguém pediu, nem encostada, nem emendada.
  expect(lidas(postas)).toEqual(postas.map((p) => naGrade(p.palavra)).sort())
  expect(ligadas(postas)).toBe(quantas)
  const m = ler(postas)
  expect(m.linhas).toBeLessThanOrEqual(m.colunas)
  return m
}

describe('gerador da cruzadinha', () => {
  it('com centenas de sementes, sempre consegue uma grade certa', () => {
    for (let s = 0; s < 400; s++) conferir(montarCruzada(embaralhar(PISTAS, comSemente(s)), s))
  }, 60_000)

  it('consegue com qualquer grupo pequeno da lista de verdade', () => {
    for (let s = 0; s < 150; s++) {
      const poucas = embaralhar(PISTAS, comSemente(s + 1000)).slice(0, 24)
      conferir(montarCruzada(poucas, s))
    }
  }, 60_000)

  it('a mesma semente e a mesma lista dão a mesma grade; outra semente, outra grade', () => {
    expect(montarCruzada(PISTAS, 5)).toEqual(montarCruzada(PISTAS, 5))
    expect(montarCruzada(PISTAS, 5)).not.toEqual(montarCruzada(PISTAS, 6))
  })

  it('prefere as primeiras da lista e só vai mais longe quando elas não se cruzam', () => {
    for (let s = 0; s < 60; s++) {
      const lista = embaralhar(PISTAS, comSemente(s))
      const longe = Math.max(...montarCruzada(lista, s).map((p) => lista.findIndex((x) => x.palavra === p.palavra)))
      expect(longe).toBeLessThan(QUANTAS * 4)
    }
    const soDepois = [...['XXX', 'WWW', 'KKK', 'QQQ', 'YYY', 'ZZZ', 'HHH', 'VVV', 'JJJ', 'FFF', 'GGG', 'PPP', 'BBB', 'CCC'].map((palavra) => ({ palavra })), ...PISTAS]
    conferir(montarCruzada(soDepois, 1))
  })

  it('duas palavras iguais sem o acento não entram juntas, e palavra maior que a grade fica de fora', () => {
    const lista = [{ palavra: 'Judá' }, { palavra: 'juda' }, { palavra: 'Nabucodonosor' }, ...PISTAS]
    for (let s = 0; s < 40; s++) {
      const palavras = montarCruzada(lista, s).map((p) => naGrade(p.palavra))
      expect(new Set(palavras).size).toBe(QUANTAS)
      expect(palavras).not.toContain('NABUCODONOSOR')
    }
  })

  it('quando é impossível, diz em vez de girar para sempre', () => {
    expect(() => montarCruzada(['XXX', 'WWW', 'KKK'].map((palavra) => ({ palavra })), 1, 3)).toThrow()
    expect(() => montarCruzada([], 1)).toThrow()
  })

  it('numera da esquerda para a direita e de cima para baixo, com um número só por casa', () => {
    const m = ler([
      { palavra: 'Sal', l: 0, c: 0, deitada: true },
      { palavra: 'Lua', l: 0, c: 2, deitada: false },
      { palavra: 'Selo', l: 0, c: 0, deitada: false },
    ])
    expect(m.palavras.map((w) => [w.palavra, w.numero])).toEqual([['Sal', 1], ['Lua', 2], ['Selo', 1]])
    expect([m.linhas, m.colunas]).toEqual([4, 3])
    expect(m.casas.get(0)).toEqual({ letra: 'S', deitada: 0, empe: 2, numero: 1 })
  })
})

describe('as pistas', () => {
  it('cada palavra cabe na grade, tem pista, endereço que existe e não se repete', () => {
    const vistas = new Set<string>()
    for (const { palavra, pista, ref } of PISTAS) {
      const letras = naGrade(palavra)
      expect(letras.length, palavra).toBeGreaterThanOrEqual(3)
      expect(letras.length, palavra).toBeLessThanOrEqual(LADO)
      expect(vistas.has(letras), palavra).toBe(false)
      vistas.add(letras)
      expect(pista.trim(), palavra).not.toBe('')
      expect(lerTrecho(ref), palavra).toBeTruthy()
    }
  })
})

describe('a partida', () => {
  const nova = (s = 3) => {
    const p = novaPartida(new Map(), new Date(0), comSemente(s))
    return { p, m: ler(p.postas) }
  }
  const escrever = (m: ReturnType<typeof ler>, p: Partida, n: number) => m.palavras[n].casas.reduce((x, k) => por(m, x, k, m.casas.get(k)!.letra), p)

  it('mostra antes as palavras que a pessoa ainda não viu', () => {
    const vistos = new Map(PISTAS.slice(0, -40).map((x) => [naGrade(x.palavra).toLowerCase(), 1]))
    const novas = new Set(PISTAS.slice(-40).map((x) => x.palavra))
    for (let s = 0; s < 20; s++) expect(novaPartida(vistos, new Date(0), comSemente(s)).postas.filter((w) => novas.has(w.palavra)).length).toBe(QUANTAS)
  })

  it('palavra certa trava; letra errada não trava nada', () => {
    const { p, m } = nova()
    const [k, outra] = m.palavras[0].casas
    const errada = m.casas.get(k)!.letra === 'W' ? 'K' : 'W'
    const x = por(m, p, k, errada)
    expect(x.letras[k]).toBe(errada)
    expect(presa(m, x, k)).toBe(false)
    const pronta = escrever(m, x, 0)
    expect(certa(m, pronta, 0)).toBe(true)
    expect(faltam(m, pronta)).toBe(QUANTAS - 1)
    expect(por(m, pronta, outra, 'W')).toBe(pronta)
    expect(por(m, pronta, outra)).toBe(pronta)
  })

  it('cheia com uma letra trocada não acaba; consertada, acaba', () => {
    const { p, m } = nova()
    const certas = Object.fromEntries([...m.casas].map(([k, c]) => [k, c.letra]))
    const k = m.palavras[0].casas.find((x) => m.casas.get(x)!.empe === undefined)!
    const x = { ...p, letras: { ...certas, [k]: certas[k] === 'W' ? 'K' : 'W' } }
    expect(cheia(m, x)).toBe(true)
    expect(faltam(m, x)).toBe(1)
    const fim = por(m, x, k, certas[k])
    expect(fim.etapa).toBe('fim')
    expect(contas(fim)).toEqual({ pontos: 35, certas: 7, total: 7 })
    expect(por(m, fim, k)).toBe(fim)
  })

  it('uma letra: revela a da casa ou a primeira que falta, trava, e a palavra passa a valer 2 uma vez só', () => {
    const { p, m } = nova()
    const { casas, palavra } = m.palavras[2]
    const r = revelar(m, p, 2, casas[1])!
    expect(r.k).toBe(casas[1])
    expect(presa(m, r.p, r.k)).toBe(true)
    const r2 = revelar(m, r.p, 2, casas[1])!
    expect(r2.k).toBe(casas[0])
    expect(r2.p.dicas).toEqual([palavra])
    expect(contas(r2.p)).toEqual({ pontos: 32, certas: 6, total: 7 })
    expect(revelar(m, escrever(m, p, 2), 2, casas[0])).toBeNull()
  })

  it('todas com ajuda, até a última letra, ainda fecha a grade', () => {
    const { p, m } = nova(8)
    let x = p
    for (let n = 0; n < QUANTAS; n++) for (let r = revelar(m, x, n, -1); r; r = revelar(m, x, n, -1)) x = r.p
    expect(x.etapa).toBe('fim')
    expect(contas(x).pontos).toBe(pontosDaCruzada(QUANTAS, x.dicas.length))
  })

  it('aceita de volta o que guardou e recusa o que não faz sentido', () => {
    const { p, m } = nova()
    const volta = (x: unknown) => confere(JSON.parse(JSON.stringify(x)))
    expect(volta(p)).toBe(true)
    expect(volta(revelar(m, p, 1, -1)!.p)).toBe(true)
    let fim = p
    for (let n = 0; n < QUANTAS; n++) fim = escrever(m, fim, n)
    expect(volta({ ...fim, etapa: 'resultado' })).toBe(true)
    const [w, ...resto] = p.postas
    for (const ruim of [null, [], {}, { ...p, postas: resto }, { ...p, postas: [{ ...w, palavra: 'Ninguém' }, ...resto] }, { ...p, postas: [{ ...w, c: 9, l: 9 }, ...resto] }, { ...p, etapa: 'fim' }, { ...fim, etapa: 'jogo' }, { ...p, letras: { 0: 'ab' } }, { ...p, letras: { 99999: 'A' } }, { ...p, reveladas: [99999] }, { ...p, dicas: ['Ninguém'] }])
      expect(volta(ruim)).toBe(false)
  })
})
