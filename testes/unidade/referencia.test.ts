import { describe, expect, it } from 'vitest'
import bloqueios from '../../conteudo/bloqueios.json'
import { citar, referenciaDe } from '@/nucleo/citacao'
import { codigo, enderecoLeitura, formatar, interpretar, lerCodigo, sugerirLivros, trechos, vizinhos } from '@/nucleo/referencia'
import { BASE, infoVersao } from '@/nucleo/versoes'

const ok = (t: string) => {
  const p = interpretar(t)
  return p?.tipo === 'ok' ? [p.l, p.c, p.v, p.ate].filter((x) => x !== undefined).join('.') : p
}

describe('interpretar', () => {
  it.each([
    ['Jo 3.16', 'JHN.3.16'],
    ['João 3,16', 'JHN.3.16'],
    ['joao 3 16', 'JHN.3.16'],
    ['João 3:16', 'JHN.3.16'],
    ['joão 3v16', 'JHN.3.16'],
    ['João 3:16-18', 'JHN.3.16.18'],
    ['João 3:16 a 18', 'JHN.3.16.18'],
    ['Jo. 3:16', 'JHN.3.16'],
    ['1co13', '1CO.13'],
    ['1 co 13', '1CO.13'],
    ['1ª Coríntios 13', '1CO.13'],
    ['I Coríntios 13:4-7', '1CO.13.4.7'],
    ['Primeira João 4:8', '1JN.4.8'],
    ['1 joão 4:8', '1JN.4.8'],
    ['sl 23', 'PSA.23'],
    ['Salmo 23', 'PSA.23'],
    ['salmos 119:105', 'PSA.119.105'],
    ['sl 23,1-3', 'PSA.23.1.3'],
    ['Jó 3', 'JOB.3'],
    ['JÓ 3:1', 'JOB.3.1'],
    ['Judas 5', 'JUD.1.5'],
    ['Judas 1', 'JUD.1'],
    ['Filemom 1:6', 'PHM.1.6'],
    ['atos', 'ACT'],
    ['Gênesis', 'GEN'],
    ['genesis 1', 'GEN.1'],
    ['cantares 2', 'SNG.2'],
    ['ap 22:21', 'REV.22.21'],
    ['Marcos 5:19', 'MRK.5.19'],
    ['mc 5:19', 'MRK.5.19'],
    // jeito de quem dita por voz
    ['João capítulo 3', 'JHN.3'],
    ['joão cap. 3', 'JHN.3'],
    ['João 3 versículo 16', 'JHN.3.16'],
    ['João, capítulo 3, versículos 16 a 18.', 'JHN.3.16.18'],
    ['1 Coríntios capitulo 13 v. 4', '1CO.13.4'],
    // vários capítulos: abre o primeiro
    ['Gênesis 1-3', 'GEN.1'],
    ['Mateus 5 a 7', 'MAT.5'],
    ['Salmos 1 até 3', 'PSA.1'],
    ['Rute 1 e 2', 'RUT.1'],
    ['Judas 3-5', 'JUD.1.3'],
    // o trecho passa para outro capítulo: vai até o fim do primeiro
    ['Gênesis 1:1-2:3', 'GEN.1.1.31'],
    ['Gn 1.1 a 2.3', 'GEN.1.1.31'],
    ['Marcos 5:19-6:3', 'MRK.5.19.43'],
    // no meio da digitação
    ['Salmo 23.', 'PSA.23'],
    ['João 3:', 'JHN.3'],
    ['João 3:16-', 'JHN.3.16'],
    ['Mateus 5 a', 'MAT.5'],
    ['João 3 v', 'JHN.3'],
    ['João 3 versículo', 'JHN.3'],
    // sem o número do livro: o primeiro que tem o que foi pedido
    ['corintios 13', '1CO.13'],
    ['timoteo 3:16', '1TI.3.16'],
    ['timóteo 3:17', '2TI.3.17'],
    ['reis 3', '1KI.3'],
    ['reis 23', '2KI.23'],
    ['samuel 17', '1SA.17'],
  ])('%s → %s', (texto, esperado) => expect(ok(texto)).toBe(esperado))

  it('sem o número do livro, sugere os outros que têm o mesmo trecho', () => {
    expect(interpretar('corintios 13')).toMatchObject({ l: '1CO', outros: ['2CO'] })
    expect(interpretar('corintios 16')).toMatchObject({ l: '1CO', outros: [] })
    expect(interpretar('pedro 1:3')).toMatchObject({ l: '1PE', c: 1, v: 3, outros: ['2PE'] })
    // só o nome continua sendo uma palavra: a lista de livros mostra os dois
    expect(interpretar('corintios')).toBeNull()
    expect(sugerirLivros('corintios').map((l) => l.id)).toEqual(['1CO', '2CO'])
  })

  it('sugere primeiro o livro que o texto diz', () => {
    const ids = (t: string) => sugerirLivros(t).map((l) => l.id)
    expect(ids('jó')[0]).toBe('JOB')
    expect(ids('jo').slice(0, 2)).toEqual(['JHN', 'JOB'])
    expect(ids('II Reis')).toEqual(['2KI'])
    expect(ids('i corintios')).toEqual(['1CO'])
    expect(ids('xyz')).toEqual([])
    expect(new Set(ids('jo')).size).toBe(ids('jo').length)
  })

  it('sem acento, Jo abre João e sugere Jó', () => {
    expect(interpretar('Jo 3')).toMatchObject({ l: 'JHN', c: 3, outros: ['JOB'] })
    expect(interpretar('jo 30')).toMatchObject({ tipo: 'ok', l: 'JOB', c: 30 })
    expect(interpretar('Jó 3')).toMatchObject({ l: 'JOB', outros: [] })
  })

  it('explica o que existe quando o número passa', () => {
    expect(interpretar('João 99:1')).toMatchObject({ tipo: 'fora', mensagem: 'João tem 21 capítulos.' })
    expect(interpretar('João 3:99')).toMatchObject({ tipo: 'fora', mensagem: 'João 3 tem 36 versículos.' })
    expect(interpretar('Salmo 151')).toMatchObject({ tipo: 'fora', mensagem: 'Salmos tem 150 capítulos.' })
    expect(interpretar('João 0')).toMatchObject({ tipo: 'fora' })
  })

  it.each(['amor', 'amor de Deus', '', '   ', '3:16', '144', 'pai nosso', 'no', 'deus 1', 'a', '12 tribos', '7 igrejas', 'capítulo 3', 'versículo 16', '3 reis 1', 'amor.', 'paz:'])('"%s" não é referência', (t) =>
    expect(interpretar(t)).toBeNull(),
  )
})

describe('endereço da leitura', () => {
  it.each([
    [{ l: 'JHN' }, '/ler?l=JHN&c=1'],
    [{ l: 'JHN', c: 3, v: 16 }, '/ler?l=JHN&c=3&v=16'],
    [{ l: 'JHN', c: 3, v: 2, ate: 4 }, '/ler?l=JHN&c=3&v=2-4'],
    [{ l: 'JHN', c: 3, v: 2, ate: 2 }, '/ler?l=JHN&c=3&v=2'],
    [{ l: 'JHN', c: 3, vs: [] }, '/ler?l=JHN&c=3'],
    [{ l: 'GEN', c: 6, vs: [14, 17, 18, 22], de: 'memoria' }, '/ler?l=GEN&c=6&v=14,17-18,22&de=memoria'],
  ])('%o vira %s', (r, endereco) => expect(enderecoLeitura(r)).toBe(endereco))
})

describe('códigos e formatos', () => {
  it('vai e volta', () => {
    expect(codigo({ l: '1CO', c: 13, v: 4 })).toBe('1CO.13.4')
    expect(lerCodigo('1CO.13.4')).toEqual({ l: '1CO', c: 13, v: 4 })
    expect(lerCodigo('MRK.5.19')).toEqual({ l: 'MRK', c: 5, v: 19 })
    for (const ruim of ['XXX.1.1', 'JHN.3.99', 'JHN.0.1', 'JHN.3', 'JHN.3.0', '<b>']) expect(lerCodigo(ruim)).toBeNull()
  })
  it('formata em português', () => {
    expect(formatar({ l: 'PSA', c: 23, v: 2 })).toBe('Salmo 23:2')
    expect(formatar({ l: 'PSA' })).toBe('Salmos')
    expect(formatar({ l: 'JHN', c: 3, v: 16, ate: 18 }, true)).toBe('Jo 3:16-18')
    expect(trechos([5, 1, 2, 3, 3])).toBe('1-3, 5')
  })
  it('passa de um livro para o outro', () => {
    expect(vizinhos('GEN', 1)).toEqual({ antes: undefined, depois: { l: 'GEN', c: 2 } })
    expect(vizinhos('MAL', 4)).toEqual({ antes: { l: 'MAL', c: 3 }, depois: { l: 'MAT', c: 1 } })
    expect(vizinhos('MAT', 1).antes).toEqual({ l: 'MAL', c: 4 })
    expect(vizinhos('REV', 22).depois).toBeUndefined()
  })
})

describe('citação', () => {
  const v = (n: number, t: string, ate?: number) => ({ v: n, ate, p: [t, { n: 'nota' }] })
  it('junta versículos, mostra o salto e credita a tradução', () => {
    expect(citar('JHN', 3, [v(18, 'C.'), v(16, 'A,'), v(17, 'B.')])).toBe(`A, B. C.\n\nJoão 3:16-18 (${infoVersao(BASE).curto})`)
    expect(citar('ACT', 8, [v(36, 'A.'), v(37, ''), v(38, 'C.')], 'Outra')).toBe('A. C.\n\nAtos 8:36-38 (Outra)')
    expect(citar('JHN', 3, [v(16, 'A.'), v(20, 'D.')])).toBe(`A. [...] D.\n\nJoão 3:16, 20 (${infoVersao(BASE).curto})`)
    expect(referenciaDe('MRK', 5, [v(18, 'x', 19)])).toBe('Marcos 5:18-19')
    expect(citar('MRK', 5, [v(18, 'x', 19), v(20, 'y')])).toContain('x y\n\nMarcos 5:18-20')
  })
})

it('bloqueios apontam para versículos que existem', () => {
  for (const b of bloqueios) {
    const r = lerCodigo(b.ref)
    expect(r, b.ref).not.toBeNull()
    if ('ate' in b) expect(lerCodigo(codigo({ ...r!, v: b.ate as number })), b.ref).not.toBeNull()
  }
})
