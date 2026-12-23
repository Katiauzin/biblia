import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerAjustes, mudarAjustes, PADRAO } from '@/dados/ajustes'
import { apagarTudo, guardarArquivo, importar, lerArquivo, lerGuardado } from '@/dados/backup'
import { banco, NOTA_MAX } from '@/dados/banco'
import { soNaMemoria } from '@/dados/naAba'
import { BackupInvalido, COMECO, diferencas, juntar, lerBackup, montarBackup, NADA, nomeDoArquivo, TAMANHO_MAX, type Backup } from '@/nucleo/backup'
import { pontosDe } from '@/dados/progresso'
import { comSemente } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import type { Guardado } from '@/nucleo/guardados'
import { deHoje } from '@/nucleo/rever'
import { BASE, EXTRAS } from '@/nucleo/versoes'

const AGORA = Date.parse('2026-12-22T15:00:00Z')
const DIA = 86_400_000
const ontem = AGORA - DIA
const HOJE = diaCorrido(new Date(AGORA))

/** Uma versão que não é a principal. */
const OUTRA = EXTRAS[0].id

const cheio: Guardado = {
  marcacoes: [
    { ref: 'JHN.3.16', cor: 'verde', em: ontem },
    { ref: 'PSA.23.1', cor: 'amarelo', em: ontem + 1 },
  ],
  favoritos: [{ ref: 'JHN.3.16', em: ontem }],
  notas: [{ ref: 'ROM.8.28', texto: 'uma ideia\n\ncom <b>dois</b> parágrafos & "aspas"', em: ontem }],
  posicoes: [{ livro: 'JHN', c: 15, v: 9, em: ontem }],
  leituras: [{ cap: 'JHN.3', em: ontem }],
  respostas: [{ id: 'reis-001', em: ontem, tema: 'reis', nivel: 'facil', certa: true }],
  partidas: [
    { jogo: 'quiz', em: ontem, dia: HOJE - 1, modo: 'dia', pontos: 60, certas: 4, total: 5 },
    { jogo: 'quem', em: ontem, dia: HOJE - 1, pontos: 18, certas: 2, total: 3, poucasDicas: 1 },
  ],
  vistos: [{ item: 'quem/davi', em: ontem }],
  dias: [{ dia: HOJE - 1, em: ontem }],
  planos: [{ id: 'nt90', inicio: HOJE - 3, depois: ['MAT.2'], em: ontem }],
  lidosNoPlano: [{ plano: 'nt90', t: 'MAT.1', em: ontem }],
  fios: [{ dia: HOJE - 1, ref: 'JHN.15.9', passo: 'pensar', versao: OUTRA, de: 2, ate: 5, em: ontem }],
  rever: [
    { item: 'quiz/reis-001', passo: 1, vence: HOJE + 3, em: ontem, visto: HOJE - 1 },
    { item: 'decor/JHN.3.16', passo: 0, vence: HOJE, em: ontem, decor: { feito: 4, versao: BASE, de: 0, ate: 14 } },
    { item: 'vf/criacao-01', passo: 5, vence: HOJE - 1, em: ontem, fora: true },
  ],
}
const so = (parte: Partial<Guardado>): Guardado => ({ ...NADA, ...parte })
const backup = (g: Guardado = cheio) => montarBackup(g, { ...PADRAO, tema: 'escuro' }, new Date(AGORA))
/** Um arquivo com qualquer coisa dentro, certa ou errada. */
const arquivo = (mexer: (b: Backup & Record<string, unknown>) => void) => {
  const b = JSON.parse(JSON.stringify(backup()))
  mexer(b)
  return JSON.stringify(b)
}
const ler = (texto: string) => lerBackup(texto, AGORA)
const motivo = (texto: string) => {
  try {
    ler(texto)
  } catch (e) {
    if (e instanceof BackupInvalido) return e.message
    throw e
  }
  return 'aceitou'
}

describe('fazer', () => {
  it('sai e volta igual', () => {
    const b = backup()
    expect(Object.keys(b)).toEqual(['formato', 'app', 'criadoEm', 'dados'])
    expect(Object.keys(b.dados).sort()).toEqual(['ajustes', 'dias', 'favoritos', 'fios', 'leituras', 'lidosNoPlano', 'marcacoes', 'notas', 'partidas', 'planos', 'posicoes', 'respostas', 'rever', 'vistos'])
    expect(ler(JSON.stringify(b))).toEqual({ criadoEm: AGORA, guardado: cheio, ajustes: { ...PADRAO, tema: 'escuro' }, daQueSaiu: false, ignorados: 0, datasAcertadas: 0 })
  })
  it('usa a data do aparelho no nome', () => {
    expect(nomeDoArquivo(new Date(2026, 0, 5, 23, 59))).toBe('grao-a-grao-2026-01-05.json')
  })
})

describe('arquivo que não serve', () => {
  const OUTRO = 'Este arquivo não é um backup do Grão a Grão.'
  const INCOMPLETO = 'Este backup está incompleto. O arquivo pode ter sido cortado ou alterado.'

  it('vazio, que não é JSON ou de outro app', () => {
    expect(motivo('')).toBe('Este arquivo está vazio.')
    expect(motivo(' \n')).toBe('Este arquivo está vazio.')
    for (const t of ['<html></html>', 'null', '3', '[]', '"grao"', '{}', '{"app":"outro","formato":1}', '{"__proto__":{"app":"grao-a-grao","formato":1}}', '['.repeat(200_000)]) expect(motivo(t)).toBe(OUTRO)
  })
  it('cortado em qualquer ponto', () => {
    const t = JSON.stringify(backup())
    for (let i = 40; i < t.length; i++) expect(motivo(t.slice(0, i))).toBe(INCOMPLETO)
  })
  it('de formato mais novo', () => {
    expect(motivo(arquivo((b) => Object.assign(b, { formato: 2, dados: 'outra coisa' })))).toBe('Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.')
  })
  it('com a estrutura errada', () => {
    const ruins: ((b: Backup & Record<string, unknown>) => void)[] = [
      (b) => Object.assign(b, { formato: '1' }),
      (b) => Object.assign(b, { formato: 0 }),
      (b) => Object.assign(b, { dados: null }),
      (b) => Object.assign(b, { dados: [] }),
      (b) => Object.assign(b, { criadoEm: 'ontem' }),
      (b) => Object.assign(b, { criadoEm: AGORA }),
      (b) => Object.assign(b.dados, { marcacoes: {} }),
      (b) => Object.assign(b.dados, { notas: 'texto' }),
      (b) => Object.assign(b.dados, { ajustes: null }),
      (b) => Reflect.deleteProperty(b.dados, 'leituras'),
    ]
    for (const r of ruins) expect(motivo(arquivo(r))).toBe(INCOMPLETO)
  })
  it('sem nada para trazer', () => {
    expect(motivo(JSON.stringify(backup(NADA)))).toBe('Este backup não traz nada que dê para guardar.')
    expect(motivo(arquivo((b) => Object.assign(b.dados, { ...NADA, favoritos: [{ ref: 'JHN.99.1', em: ontem }] })))).toBe('Este backup não traz nada que dê para guardar.')
  })
  it('grande demais nem é lido', async () => {
    const f = { size: TAMANHO_MAX + 1, text: vi.fn() } as unknown as File
    await expect(lerArquivo(f)).rejects.toThrow('grande demais')
    expect(f.text).not.toHaveBeenCalled()
  })
  it('que o aparelho não consegue abrir', async () => {
    const f = { size: 10, text: () => Promise.reject(new DOMException('', 'NotReadableError')) } as unknown as File
    await expect(lerArquivo(f)).rejects.toBeInstanceOf(BackupInvalido)
  })
})

describe('item com defeito fica de fora e é contado', () => {
  const com = (dados: Record<string, unknown[]>) => ler(arquivo((b) => Object.entries(dados).forEach(([t, l]) => (b.dados as unknown as Record<string, unknown[]>)[t].push(...l))))

  it('anotação de um trecho ou do capítulo inteiro passa; marcação, não', () => {
    const r = com({
      marcacoes: [{ ref: 'JHN.3', cor: 'azul', em: ontem }, { ref: 'JHN.3.16-18', cor: 'azul', em: ontem }],
      notas: [{ ref: 'JHN.3', texto: 'capítulo', em: ontem }, { ref: 'JHN.3.17,16,18', texto: 'trecho', em: ontem }],
    })
    expect(r.guardado.marcacoes).toEqual(cheio.marcacoes)
    expect(r.guardado.notas).toEqual([...cheio.notas, { ref: 'JHN.3', texto: 'capítulo', em: ontem }, { ref: 'JHN.3.16-18', texto: 'trecho', em: ontem }])
    expect(r.ignorados).toBe(2)
  })

  it('versículo, capítulo ou livro que não existe', () => {
    const refs = ['JHN.3.37', 'JHN.0.1', 'JHN.3.0', 'XXX.1.1', 'jhn.3.16', 'JHN.99', '', 'JHN.3.16 ', '__proto__.1.1', 'JHN.-3.16', null, 3, {}]
    const r = com({
      marcacoes: refs.map((ref) => ({ ref, cor: 'azul', em: ontem })),
      favoritos: refs.map((ref) => ({ ref, em: ontem })),
      notas: refs.map((ref) => ({ ref, texto: 'a', em: ontem })),
      posicoes: [{ livro: 'JHN', c: 22, v: 1, em: ontem }, { livro: 'JHN', c: 3, v: 1.5, em: ontem }, { livro: 'JHN', c: '3', v: 1, em: ontem }, { livro: 'XXX', c: 1, v: 1, em: ontem }],
      leituras: [{ cap: 'JHN.22', em: ontem }, { cap: 'JHN', em: ontem }, { cap: 3, em: ontem }],
    })
    expect(r.guardado).toEqual(cheio)
    expect(r.ignorados).toBe(refs.length * 3 + 7)
  })
  it('tipos trocados', () => {
    const r = com({
      marcacoes: [null, 'texto', [], { ref: 'GEN.1.1', cor: 'roxo', em: ontem }, { ref: 'GEN.1.1', cor: 'constructor', em: ontem }, { ref: 'GEN.1.1', cor: 'azul' }, { ref: 'GEN.1.1', cor: 'azul', em: '5' }, { ref: 'GEN.1.1', cor: 'azul', em: null }],
      notas: [{ ref: 'GEN.1.1', texto: 5, em: ontem }, { ref: 'GEN.1.1', texto: '  ', em: ontem }, { ref: 'GEN.1.1', texto: 'x'.repeat(NOTA_MAX + 1), em: ontem }],
    })
    expect(r.guardado).toEqual(cheio)
    expect(r.ignorados).toBe(11)
  })
  it('campos a mais e __proto__ não passam', () => {
    const texto = JSON.stringify(backup()).replace('{"ref":"JHN.3.16","cor":"verde"', '{"__proto__":{"mau":1},"constructor":1,"extra":"x","ref":"JHN.3.16","cor":"verde"')
    expect(texto).toContain('__proto__')
    const r = ler(texto)
    expect(r.guardado).toEqual(cheio)
    expect(Object.keys(r.guardado.marcacoes[0]).sort()).toEqual(['cor', 'em', 'ref'])
    expect(({} as Record<string, unknown>).mau).toBeUndefined()
  })
  it('código com zeros à esquerda vira o código certo, sem repetir', () => {
    const r = com({ favoritos: [{ ref: 'JHN.03.016', em: ontem - 5 }] })
    expect(r.guardado.favoritos).toEqual(cheio.favoritos)
  })
  it('HTML na anotação continua sendo só texto', () => {
    const r = ler(arquivo((b) => (b.dados.notas[0].texto = '<img src=x onerror=alert(1)>')))
    expect(r.guardado.notas[0].texto).toBe('<img src=x onerror=alert(1)>')
  })
  it('leva a versão da Bíblia em que a pessoa lê', () => {
    expect(ler(arquivo((b) => Object.assign(b.dados.ajustes, { versao: OUTRA }))).ajustes!.versao).toBe(OUTRA)
  })
  it('ajustes estranhos voltam ao padrão', () => {
    expect(ler(arquivo((b) => Object.assign(b.dados.ajustes, { tema: 'rosa', letra: 999, x: 1 }))).ajustes).toEqual({ ...PADRAO, letra: 34 })
    expect(ler(arquivo((b) => Object.assign(b.dados.ajustes, { versao: 'arc' }))).ajustes!.versao).toBe(BASE)
  })
  it('um backup feito com uma versão que saiu do app entra inteiro, e a leitura passa para a principal', () => {
    const r = ler(
      arquivo((b) => {
        Object.assign(b.dados.ajustes, { versao: 'blivre' })
        Object.assign(b.dados.fios[0], { versao: 'blivre' })
        Object.assign(b.dados.rever[1].decor!, { versao: 'blivre' })
      }),
    )
    expect(r).toMatchObject({ ignorados: 0, datasAcertadas: 0, daQueSaiu: true, ajustes: { ...PADRAO, tema: 'escuro', versao: BASE } })
    expect(ler(arquivo(() => {})).daQueSaiu).toBe(false)
    const { fios, rever, ...resto } = r.guardado
    const { fios: osFios, rever: osRever, ...oResto } = cheio
    // As marcas, os favoritos, as anotações e os lugares de leitura continuam nos mesmos versículos.
    expect(resto).toEqual(oResto)
    // O Fio do dia fica com as palavras que a pessoa escolheu e sem a versão, que não existe mais.
    const semVersao = { ...osFios[0] }
    delete semVersao.versao
    expect(fios).toEqual([semVersao])
    // O versículo guardado de cor fica com o passo e o dia de voltar, agora no texto da principal, inteiro.
    expect(rever).toEqual(osRever.map((x) => (x.decor ? { ...x, decor: { feito: x.decor.feito, versao: BASE } } : x)))
  })
})

describe('jogos e planos', () => {
  const com = (t: string, itens: unknown[]) => ler(arquivo((b) => (b.dados as unknown as Record<string, unknown[]>)[t].push(...itens)))
  it('um backup de antes dos jogos continua entrando', () => {
    const r = ler(arquivo((b) => ['respostas', 'partidas', 'vistos', 'dias', 'planos', 'lidosNoPlano'].forEach((t) => Reflect.deleteProperty(b.dados, t))))
    expect(r.ignorados).toBe(0)
    // Os dias saem das leituras, como na atualização do banco do aparelho.
    expect(r.guardado).toEqual({ ...cheio, respostas: [], partidas: [], vistos: [], planos: [], lidosNoPlano: [] })
  })
  it('no backup sem dias, cada dia de leitura entra uma vez, com a primeira hora; se a lista veio, vale ela', () => {
    const leituras = [2, 0, 1].flatMap((n) => [0, 1].map((h) => ({ cap: `JHN.${n * 2 + h + 1}`, em: ontem - n * DIA + h * 60_000 })))
    const velho = (dias?: unknown[]) =>
      ler(
        arquivo((b) => {
          b.dados.leituras = leituras
          Object.assign(b.dados, { dias })
        }),
      ).guardado.dias
    expect(velho()).toEqual([2, 1, 0].map((n) => ({ dia: HOJE - 1 - n, em: ontem - n * DIA })))
    expect(velho([])).toEqual([])
  })
  it('um arquivo feito pela versão publicada em dezembro de 2026 entra inteiro', () => {
    const texto = '{"formato":1,"app":"grao-a-grao","criadoEm":"2026-12-22T15:00:00.000Z","dados":{"marcacoes":[{"ref":"JHN.3.16","cor":"verde","em":1797865200000}],"favoritos":[{"ref":"JHN.3.16","em":1797865200000}],"notas":[{"ref":"ROM.8.28-30","texto":"uma \\"ideia\\"\\n\\ne outra","em":1797865200000}],"posicoes":[{"livro":"JHN","c":15,"v":9,"em":1797865200000}],"leituras":[{"cap":"JHN.3","em":1797865200000}],"respostas":[{"id":"reis-001","em":1797865200000,"tema":"reis","nivel":"facil","certa":true}],"partidas":[{"jogo":"quiz","em":1797865200000,"dia":20808,"modo":"dia","pontos":60,"certas":4,"total":5},{"jogo":"quem","em":1797865200000,"dia":20808,"pontos":18,"certas":2,"total":3,"poucasDicas":1}],"vistos":[{"item":"quem/davi","em":1797865200000}],"dias":[{"dia":20808,"em":1797865200000}],"planos":[{"id":"salmos30","inicio":20805,"fim":20834,"depois":["PSA.3"],"em":1797865200000}],"lidosNoPlano":[{"plano":"salmos30","t":"PSA.1","em":1767225600000},{"plano":"salmos30","t":"PSA.2","em":1797865200000}],"ajustes":{"tema":"escuro","letra":20,"corrido":false,"notas":true,"animacoes":"auto","voz":1},"medalhas":["primeiro-fio"]}}'
    const r = ler(texto)
    // Naquele tempo os ajustes não diziam a versão: só havia a que saiu.
    expect(r).toMatchObject({ criadoEm: AGORA, medalhas: ['primeiro-fio'], daQueSaiu: true, ignorados: 0, datasAcertadas: 0 })
    const { ajustes, medalhas, ...dados } = JSON.parse(texto).dados
    // O Fio do dia e o que volta para rever vieram depois: faltam no arquivo e ficam vazios.
    expect(r.guardado).toEqual({ ...dados, fios: [], rever: [] })
    // O que o app aprendeu depois entra com o valor de sempre.
    expect([r.ajustes, r.medalhas]).toEqual([{ ...PADRAO, ...ajustes }, medalhas])
  })
  it('Fio do dia e revisões: só entra o que faz sentido, e uma data impossível não esconde nada para sempre', () => {
    const r = ler(
      arquivo((b) => {
        b.dados.fios = [
          { dia: HOJE, ref: 'JHN.3.16', passo: 'orar', de: 5, ate: 2, versao: 'nvi', em: ontem },
          { dia: HOJE - 1, ref: 'JHN.3.99', passo: 'orar', em: ontem },
          { dia: HOJE - 2, ref: 'JHN.3.16', passo: 'dormir', em: ontem },
        ] as never
        b.dados.rever = [
          { item: 'quiz/reis-001', passo: 2, vence: 9_999_999, em: ontem },
          { item: 'quiz/reis-002', passo: 9, vence: HOJE, em: ontem },
          { item: '<b>quiz</b>', passo: 0, vence: HOJE, em: ontem },
          { item: 'decor/JHN.3.16', passo: 0, vence: HOJE, em: ontem },
        ] as never
      }),
    )
    expect(r.guardado.fios).toEqual([{ dia: HOJE, ref: 'JHN.3.16', passo: 'orar', em: ontem }])
    expect(r.guardado.rever).toEqual([{ item: 'quiz/reis-001', passo: 2, vence: HOJE - 1, em: ontem }])
    expect(r.ignorados).toBe(5)
  })
  it('o que a pessoa já reviu hoje vai no backup: no outro aparelho, os cinco do dia não recomeçam', () => {
    const itens = Array.from({ length: 7 }, (_, i) => ({ item: `quiz/reis-00${i + 1}`, passo: 0, vence: i < 5 ? HOJE + 3 : HOJE, em: AGORA - 9000 + i, ...(i < 5 && { visto: HOJE }) }))
    const la = ler(JSON.stringify(backup(so({ rever: itens })))).guardado.rever
    expect(la).toEqual(itens)
    expect(deHoje(la, HOJE)).toEqual([])
    expect(deHoje(la, HOJE + 1)).toHaveLength(2)
    // Um dia que não existe não conta como visto, e não tira o item.
    for (const visto of [HOJE + 400, -1, 1.5, '20810', null]) expect(ler(arquivo((b) => (b.dados.rever = [{ ...itens[5], visto }] as never))).guardado.rever).toEqual([itens[5]])
  })
  it('lista dos jogos estragada recusa o arquivo', () => {
    expect(motivo(arquivo((b) => Object.assign(b.dados, { partidas: {} })))).toContain('incompleto')
  })
  it.each<[string, unknown[]]>([
    ['respostas', [{ id: 'reis-1', em: ontem, tema: 'reis', nivel: 'facil', certa: true }, { id: 'reis-001', em: ontem, tema: 'x', nivel: 'facil', certa: true }, { id: 'reis-001', em: ontem, tema: 'reis', nivel: 'facil', certa: 'sim' }]],
    ['partidas', [{ jogo: 'x', em: ontem, dia: HOJE, pontos: 1, certas: 1, total: 1 }, { jogo: 'quiz', em: ontem, dia: HOJE, pontos: -5, certas: 1, total: 1 }, { jogo: 'quiz', em: ontem, dia: HOJE, pontos: 5, certas: 2, total: 1 }, { jogo: 'quiz', em: ontem, dia: 'ontem', pontos: 5, certas: 1, total: 1 }]],
    ['vistos', [{ item: 'davi', em: ontem }, { item: 'quem/<b>', em: ontem }]],
    ['dias', [{ dia: '1', em: ontem }, { dia: HOJE + 0.5, em: ontem }, { em: ontem }]],
    ['planos', [{ id: 'x', inicio: HOJE, depois: [], em: ontem }, { id: 'ano', inicio: '1', depois: [], em: ontem }, { id: 'ano', inicio: HOJE, em: ontem }]],
    ['lidosNoPlano', [{ plano: 'ano', t: 'GEN.99', em: ontem }, { plano: 'x', t: 'GEN.1', em: ontem }]],
  ])('defeito em %s fica de fora e é contado', (t, itens) => {
    const r = com(t, itens)
    expect(r.guardado).toEqual(cheio)
    expect(r.ignorados).toBe(itens.length)
  })
  it('trecho estragado em "ler depois" sai sem derrubar o plano', () => {
    const r = com('planos', [{ id: 'ano', inicio: HOJE, depois: ['GEN.1', 'GEN.99', 5, 'GEN.1'], em: ontem }])
    expect(r.guardado.planos[1]).toEqual({ id: 'ano', inicio: HOJE, depois: ['GEN.1'], em: ontem })
  })
  it('juntar soma, sem contar a mesma resposta ou partida duas vezes', () => {
    const outro = so({
      respostas: [cheio.respostas[0], { ...cheio.respostas[0], em: ontem + 9, certa: false }],
      partidas: [cheio.partidas[0], { ...cheio.partidas[0], em: ontem + 9 }],
      dias: [{ dia: HOJE - 1, em: ontem + 9 }, { dia: HOJE, em: AGORA }],
      planos: [{ id: 'nt90', inicio: HOJE, depois: [], em: AGORA }],
    })
    const g = juntar(cheio, outro).guardado
    expect(g.respostas).toHaveLength(2)
    expect(g.partidas).toHaveLength(3)
    expect(g.dias).toEqual([{ dia: HOJE - 1, em: ontem }, { dia: HOJE, em: AGORA }])
    expect(g.planos).toEqual(outro.planos)
    expect(diferencas(g, juntar(g, outro).guardado)).toEqual([])
    expect(diferencas(g, juntar(g, cheio).guardado)).toEqual([])
  })
})

describe('datas impossíveis', () => {
  const comData = (em: number, criadoEm?: string) =>
    ler(
      arquivo((b) => {
        b.dados.favoritos[0].em = em
        if (criadoEm) b.criadoEm = criadoEm
      }),
    )
  it('o item fica, com a data do backup', () => {
    for (const em of [0, -1, 1000, AGORA + 40 * DIA, 8.64e15, Number.MAX_VALUE]) {
      const r = comData(em)
      expect(r.guardado.favoritos).toEqual([{ ref: 'JHN.3.16', em: AGORA }])
      expect(r).toMatchObject({ ignorados: 0, datasAcertadas: 1 })
    }
  })
  it('backup com data no futuro perde a data, mas não os itens', () => {
    const r = comData(AGORA + 900 * DIA, '2029-01-01T00:00:00Z')
    expect(r.criadoEm).toBeNull()
    expect(r.guardado.favoritos[0].em).toBeLessThan(ontem)
    expect(r.guardado.marcacoes).toEqual(cheio.marcacoes)
  })
  it('o mesmo arquivo, lido meses depois, dá o mesmo resultado', () => {
    const t = arquivo((b) => (b.dados.favoritos[0].em = AGORA + 40 * DIA))
    expect(lerBackup(t, AGORA + 90 * DIA).guardado).toEqual(ler(t).guardado)
  })
})

describe('relógio errado', () => {
  const partida = { jogo: 'quiz', em: ontem, dia: HOJE - 1, modo: 'treino', pontos: 50, certas: 4, total: 10 } as const
  it('no aparelho que recebe, atrasado: o backup bom entra inteiro', () => {
    const g = so({ partidas: [partida, { ...partida, em: AGORA - 5000, dia: HOJE }], dias: [{ dia: HOJE - 1, em: ontem }, { dia: HOJE, em: AGORA - 5000 }], favoritos: [{ ref: 'JHN.3.16', em: AGORA - 5000 }] })
    for (const atraso of [6, 60, 3000]) {
      const r = lerBackup(JSON.stringify(backup(g)), AGORA - atraso * DIA)
      expect(r.guardado).toEqual(g)
      expect(r).toMatchObject({ criadoEm: null, ignorados: 0, datasAcertadas: 0 })
    }
  })
  it('no aparelho que fez o backup, adiantado enquanto a pessoa jogava: nada se perde, e o que tem chave própria é acertado', () => {
    const [longe, dia] = [AGORA + 400 * DIA, HOJE + 400]
    const r = ler(
      JSON.stringify(
        backup(
          so({
            partidas: [{ ...partida, em: longe, dia }, { ...partida, em: longe + 1, dia, pontos: 60 }, { ...partida, dia }, { ...partida, jogo: 'quem', em: longe, dia }],
            respostas: [1, 2].map((n) => ({ id: 'reis-001', em: longe + n, tema: 'reis', nivel: 'facil', certa: true })),
            dias: [{ dia, em: longe }],
            planos: [{ id: 'nt90', inicio: dia + 900, depois: ['MAT.2'], em: longe }],
          }),
        ),
      ),
    )
    expect(r).toMatchObject({ ignorados: 0, datasAcertadas: 8 })
    expect(r.guardado.partidas.map((p) => p.pontos).sort()).toEqual([50, 50, 50, 60])
    expect(r.guardado.partidas.map((p) => p.dia).sort()).toEqual([HOJE - 1, HOJE, HOJE, HOJE])
    expect(r.guardado.respostas).toHaveLength(2)
    // O dia é a própria chave: trocado pelo do backup, cada backup traria um dia que não houve.
    expect(r.guardado.dias).toEqual([{ dia, em: longe }])
    expect(r.guardado.planos).toEqual([{ id: 'nt90', inicio: HOJE, depois: ['MAT.2'], em: AGORA }])
    // Trazer o mesmo arquivo outra vez não conta de novo.
    expect(diferencas(r.guardado, juntar(r.guardado, r.guardado).guardado)).toEqual([])
  })
  it('o desafio de um dia que não existiu guarda os pontos e não toma o lugar do desafio de hoje', () => {
    const r = ler(arquivo((b) => (b.dados.partidas = [{ ...partida, modo: 'dia', dia: HOJE + 400, em: AGORA + 400 * DIA }])))
    expect(r.guardado.partidas).toMatchObject([{ jogo: 'quiz', pontos: 50, dia: HOJE }])
    expect(r.guardado.partidas[0]).not.toHaveProperty('modo')
  })
  it('o lugar onde parou em um livro, com a hora adiantada, não passa na frente dos outros', () => {
    const { posicoes } = ler(arquivo((b) => b.dados.posicoes.push({ livro: 'GEN', c: 5, v: 3, em: AGORA + 400 * DIA }))).guardado
    expect(posicoes).toHaveLength(2)
    expect(posicoes.sort((a, b) => b.em - a.em).map((p) => p.livro)).toEqual(['JHN', 'GEN'])
  })
  it('hora sem data possível nem no backup nem no item não vira a marca da volta anterior de um plano', () => {
    const r = ler(
      arquivo((b) => {
        b.criadoEm = '2031-01-01T00:00:00Z'
        b.dados.lidosNoPlano = [{ plano: 'nt90', t: 'MAT.1', em: 5 }]
      }),
    )
    expect(r.guardado.lidosNoPlano[0].em).toBeGreaterThan(COMECO)
  })
})

describe('juntar o que foi feito com o relógio errado', () => {
  const HORA = 3_600_000
  /** Tudo o que a pessoa fez, em aparelhos cujo relógio às vezes erra. Cada passo é uma coisa feita, em horas do relógio daquela hora. */
  function historia(acaso: () => number) {
    const n = (ate: number) => Math.floor(acaso() * ate)
    const erros = [0, 0, 0, 5 * HORA, 10 * DIA, 400 * DIA, 30_000 * DIA, -400 * DIA, -20_000 * DIA]
    const erro = [erros[n(erros.length)], erros[n(erros.length)]]
    const g: Guardado = JSON.parse(JSON.stringify(NADA))
    return function passo(certa: number) {
      const em = certa + erro[n(2)]
      const dia = diaCorrido(new Date(em))
      const que = n(4)
      if (que === 0) g.respostas.push({ id: `reis-00${1 + n(9)}`, em, tema: 'reis', nivel: 'facil', certa: acaso() < 0.5 })
      else if (que === 1) g.leituras = [...g.leituras.filter((x) => x.cap !== 'JHN.3'), { cap: `PSA.${1 + g.leituras.length}`, em }]
      // O desafio é um por dia, e só quem não o fez naquele dia o faz.
      else if (que === 2 && !g.partidas.some((p) => p.dia === dia)) g.partidas.push({ jogo: 'quiz', modo: 'dia', em, dia, pontos: 10 * (1 + n(5)), certas: 3, total: 5 })
      else g.partidas.push({ jogo: 'memoria', em, dia, pontos: 1 + n(30), certas: 6, total: 6 })
      if (!g.dias.some((x) => x.dia === dia)) g.dias.push({ dia, em })
      return JSON.parse(JSON.stringify(g)) as Guardado
    }
  }
  const conta = (g: Guardado) => ({ pontos: pontosDe(g), partidas: g.partidas.length, respostas: g.respostas.length, dias: g.dias.length, leituras: g.leituras.length })
  /** O arquivo feito no aparelho `g` e aberto em outra hora. */
  const levar = (g: Guardado, feito: number, aberto = feito) => lerBackup(JSON.stringify(montarBackup(g, PADRAO, new Date(feito))), aberto)

  it('em muitas histórias, nada conta duas vezes e nada se perde: no mesmo aparelho, no outro, na volta, e com um backup por semana', () => {
    for (let s = 1; s <= 400; s++) {
      const acaso = comSemente(s)
      const passo = historia(acaso)
      let hora = AGORA
      let a: Guardado = NADA
      let b: Guardado = NADA
      for (let semana = 0; semana < 5; semana++) {
        for (let k = 0; k < 4; k++) a = passo((hora += Math.floor(acaso() * 40 * HORA) + 1))
        const lido = levar(a, hora, hora + Math.floor(acaso() * 3 * HORA))
        const quem = `história ${s}, semana ${semana}`
        expect(lido.ignorados, quem).toBe(0)
        expect(conta(juntar(a, lido.guardado).guardado), `${quem}, no mesmo aparelho`).toEqual(conta(a))
        b = juntar(b, lido.guardado).guardado
        expect(conta(b), `${quem}, no outro`).toEqual(conta(a))
        expect(conta(juntar(b, lido.guardado).guardado), `${quem}, de novo no outro`).toEqual(conta(a))
        // De volta ao primeiro, e um backup velho aberto muito depois.
        expect(conta(juntar(a, levar(b, hora + HORA).guardado).guardado), `${quem}, de volta`).toEqual(conta(a))
        expect(conta(juntar(b, levar(a, hora, hora + 500 * DIA).guardado).guardado), `${quem}, aberto depois`).toEqual(conta(a))
        hora += 7 * DIA
      }
    }
  })
  it('em muitas histórias de dois aparelhos, cada um ganha exatamente o que é do outro, e os dois ficam iguais', () => {
    for (let s = 1; s <= 200; s++) {
      const acaso = comSemente(s)
      const [passoA, passoB] = [historia(acaso), historia(acaso)]
      let hora = AGORA
      let a: Guardado = NADA
      let b: Guardado = NADA
      for (let k = 0; k < 15; k++) {
        a = passoA((hora += Math.floor(acaso() * 20 * HORA) + 1))
        b = passoB((hora += Math.floor(acaso() * 20 * HORA) + 1))
      }
      const emA = juntar(a, levar(b, hora).guardado).guardado
      const emB = juntar(b, levar(a, hora + 9 * DIA).guardado).guardado
      const chaves = (g: Guardado) => [...g.partidas.map((p) => `${p.jogo} ${p.em} ${p.pontos}`), ...g.respostas.map((r) => `${r.id} ${r.em}`), ...g.dias.map((d) => d.dia)].sort()
      const todas = [...new Set([...chaves(a), ...chaves(b)])].sort()
      expect(chaves(emA), `história ${s}`).toEqual(todas)
      expect(chaves(emB), `história ${s}`).toEqual(todas)
      expect(conta(juntar(emA, levar(emB, hora + 20 * DIA).guardado).guardado), `história ${s}, de volta`).toEqual(conta(emA))
      expect(conta(juntar(emB, levar(emA, hora + 30 * DIA).guardado).guardado), `história ${s}, de ida`).toEqual(conta(emB))
      expect(pontosDe(emA), `história ${s}`).toBe(pontosDe(emB))
    }
  })
  it('o que é novo de verdade entra, dos dois lados', () => {
    const partida = (em: number, pontos: number) => ({ jogo: 'memoria', em, dia: diaCorrido(new Date(em)), pontos, certas: 6, total: 6 }) as const
    const a = so({ partidas: [partida(AGORA + 40 * DIA, 20), partida(ontem, 7)] })
    const b = so({ partidas: [partida(AGORA + 40 * DIA + 1, 20), partida(ontem + 5, 11)] })
    expect(pontosDe(juntar(a, levar(b, AGORA).guardado).guardado)).toBe(58)
    expect(pontosDe(juntar(b, levar(a, AGORA + 60 * DIA).guardado).guardado)).toBe(58)
  })
})

describe('juntar um plano começado de novo', () => {
  const [d1, d5, d9] = [9, 5, 1].map((n) => AGORA - n * DIA)
  const t = ['MAT.1', 'MAT.2', 'MAT.3']
  const g = (em: number, ...horas: (number | null)[]) => gv([], em, ...horas)
  /** `voltas` são as horas em que o plano começou de novo. Os planos de antes desta versão não as têm. */
  const gv = (voltas: number[], em: number, ...horas: (number | null)[]) =>
    so({ planos: [{ id: 'nt90', inicio: Math.floor(em / DIA), depois: [], em, ...(voltas.length && { voltas }) }], lidosNoPlano: horas.flatMap((h, i) => (h === null ? [] : [{ plano: 'nt90' as const, t: t[i], em: h }])) })
  const horas = (a: Guardado, b: Guardado) => {
    const r = juntar(a, b).guardado
    expect(diferencas(r, juntar(r, b).guardado), 'repetir não muda nada').toEqual([])
    expect(diferencas(r, juntar(r, a).guardado), 'repetir não muda nada').toEqual([])
    return t.map((x) => r.lidosNoPlano.find((l) => l.t === x)?.em)
  }
  it('o backup do dia em que recomeçou não apaga o que foi lido depois, nem no sentido contrário', () => {
    const [recomecou, depois] = [g(d5, COMECO, COMECO, COMECO), g(d5, d5 + 1000, d9, COMECO)]
    expect(horas(depois, recomecou)).toEqual([d5 + 1000, d9, COMECO])
    expect(horas(recomecou, depois)).toEqual([d5 + 1000, d9, COMECO])
  })
  it('o backup da primeira volta não dá como lido o que a segunda ainda não leu', () => {
    const [primeira, segunda] = [g(d1, d1 + 1, d1 + 2, d1 + 3), g(d5, d9, COMECO, COMECO)]
    expect(horas(segunda, primeira)).toEqual([d9, COMECO, COMECO])
    expect(horas(primeira, segunda)).toEqual([d9, COMECO, COMECO])
  })
  it('na terceira volta, o backup do meio da segunda não dá como lido o que a terceira ainda não leu', () => {
    const [segunda, terceira] = [gv([d1], d1, d1 + 1, d1 + 2, COMECO), gv([d1, d5], d5, d9, COMECO, COMECO)]
    expect(horas(terceira, segunda)).toEqual([d9, COMECO, COMECO])
    expect(horas(segunda, terceira)).toEqual([d9, COMECO, COMECO])
  })
  it('na mesma volta, quem escolheu outro ritmo em um aparelho não perde o que leu antes no outro', () => {
    // Escolher o ritmo muda a hora do plano, mas não a volta.
    const [aqui, la] = [g(d9, COMECO, d5, COMECO), g(d1, d1 + 1, COMECO, d5 + 1)]
    expect(horas(aqui, la)).toEqual([d1 + 1, d5, d5 + 1])
    expect(horas(la, aqui)).toEqual([d1 + 1, d5, d5 + 1])
  })
  it('na mesma volta, quem só escolheu o ritmo em um aparelho não apaga o que leu no outro', () => {
    for (const volta of [[d1], []]) {
      const [leu, escolheu] = [gv(volta, d1, d1 + 1, d5, COMECO), gv(volta, d9, COMECO, COMECO, COMECO)]
      expect(horas(leu, escolheu)).toEqual([d1 + 1, d5, COMECO])
      expect(horas(escolheu, leu)).toEqual([d1 + 1, d5, COMECO])
    }
  })
  it('começar de novo sem ter terminado: o backup de antes não pula dias, e o plano que fica é o recomeçado', () => {
    // No backup, a pessoa ainda escolheu um ritmo depois de já ter recomeçado no outro aparelho.
    const [antes, denovo] = [g(d5 + 9, d1, d1 + 1, d5 + 5), gv([d5], d5, d9, null, null)]
    for (const [a, b] of [[antes, denovo], [denovo, antes]]) {
      // O que foi lido depois de recomeçar conta, em qualquer aparelho.
      expect(horas(a, b)).toEqual([d9, COMECO, d5 + 5])
      expect(juntar(a, b).guardado.planos).toEqual(denovo.planos)
    }
  })
  it('recomeçar com o relógio adiantado não tira o que foi lido depois de acertar a hora', () => {
    const futuro = AGORA + 300 * DIA
    const [aqui, velho] = [gv([futuro], futuro, d5, d9, COMECO), g(d1, d1, d1 + 1, d1 + 2)]
    expect(horas(aqui, velho)).toEqual([d5, d9, COMECO])
    expect(horas(velho, aqui)).toEqual([d5, d9, COMECO])
    expect(horas(aqui, gv([futuro], futuro, null, null, d9 + 1))).toEqual([d5, d9, d9 + 1])
  })
  it('leitura feita com o relógio do aparelho anos atrás continua lida', () => {
    const em1971 = 5 * DIA
    for (const outro of [g(d1, null, null, null), g(d1, d5, d9, null)]) {
      expect(horas(g(d1, em1971, null, null), outro)[0]).toBe(em1971)
      expect(horas(outro, g(d1, em1971, null, null))[0]).toBe(em1971)
    }
  })
  it('a hora em que o plano recomeçou entra no backup e volta igual, mesmo adiantada', () => {
    const voltas = [d1, AGORA + 300 * DIA]
    const texto = JSON.stringify(montarBackup(gv(voltas, d5, d9), PADRAO, new Date(AGORA)))
    expect(lerBackup(texto, AGORA).guardado.planos[0].voltas).toEqual(voltas)
    for (const ruim of ['"x"', '["x",-1,null]', '[]', '{}']) expect(lerBackup(texto.replace(JSON.stringify(voltas), ruim), AGORA).guardado.planos[0]).not.toHaveProperty('voltas')
  })
  it('recomeçar nos dois aparelhos, cada um por si, soma o que foi lido nos dois', () => {
    const [celular, computador] = [gv([d1], d1, d1 + 1, d5, COMECO), gv([d9], d9, COMECO, COMECO, d9 + 1)]
    expect(horas(celular, computador)).toEqual([d1 + 1, d5, d9 + 1])
    expect(horas(computador, celular)).toEqual([d1 + 1, d5, d9 + 1])
    // Depois de juntar em um, o outro leu mais um pouco antes de receber o backup.
    const noComputador = juntar(computador, gv([d1], d1, d1 + 1, COMECO, COMECO)).guardado
    expect(horas(celular, noComputador)).toEqual([d1 + 1, d5, d9 + 1])
  })
  it('em muitas histórias de um aparelho só, juntar qualquer backup antigo dele não muda o que está lido nesta volta', () => {
    for (let s = 1; s <= 300; s++) {
      const acaso = comSemente(s)
      let hora = AGORA
      const anda = () => (hora += 1 + Math.floor(acaso() * 3 * DIA))
      const backups: Guardado[] = []
      let agora = g(hora, null, null, null)
      const voltas: number[] = []
      const guarda = (em: number, h: (number | null)[]) => backups.push((agora = gv([...voltas], em, ...h)))
      for (let volta = 1; volta <= 4; volta++) {
        let em = hora
        if (volta > 1) voltas.push(hora)
        const h: (number | null)[] = t.map(() => (volta > 1 ? COMECO : null))
        guarda(em, h)
        for (const i of [...t.keys()].sort(() => acaso() - 0.5)) {
          // Escolheu outro ritmo depois de uma pausa.
          if (acaso() < 0.3) guarda((em = anda()), h)
          h[i] = anda()
          guarda(em, h)
          const lidos = (x: Guardado) => x.lidosNoPlano.filter((l) => l.em !== COMECO).map((l) => l.t).sort()
          for (const b of backups) {
            expect(lidos(juntar(agora, b).guardado), `história ${s}, volta ${volta}`).toEqual(lidos(agora))
            expect(lidos(juntar(b, agora).guardado), `história ${s}, volta ${volta}, no outro sentido`).toEqual(lidos(agora))
          }
        }
        anda()
      }
    }
  })
  it('sem recomeço, vale a primeira hora em que leu cada trecho', () => {
    expect(horas(g(d1, d5, null, d5), g(d1, d9, d9, null))).toEqual([d5, d9, d5])
  })
})

describe('juntar', () => {
  const nota = (texto: string, em = ontem) => so({ notas: [{ ref: 'JHN.3.16', texto, em }] })
  const texto = (a: string, b: string, quando = [1, 2]) => juntar(nota(a, quando[0]), nota(b, quando[1])).guardado.notas[0].texto

  it('marcação, favorito e posição: vale a mais recente', () => {
    const a = so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'azul', em: 5 }], favoritos: [{ ref: 'JHN.3.16', em: 5 }], posicoes: [{ livro: 'JHN', c: 1, v: 1, em: 5 }] })
    const b = so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: 9 }], favoritos: [{ ref: 'JHN.3.16', em: 9 }], posicoes: [{ livro: 'JHN', c: 7, v: 2, em: 9 }] })
    expect(juntar(a, b).guardado).toEqual(b)
    expect(juntar(b, a).guardado).toEqual(b)
  })
  it('na mesma hora, fica a do aparelho', () => {
    const a = so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'azul', em: 5 }] })
    expect(juntar(a, so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: 5 }] })).guardado).toEqual(a)
  })
  it('o dia que só marcas contaram continua assim só se for assim dos dois lados', () => {
    const [marca, jogou] = [so({ dias: [{ dia: HOJE, em: 5, soMarcas: true }] }), so({ dias: [{ dia: HOJE, em: 9 }] })]
    expect(juntar(marca, marca).guardado).toEqual(marca)
    for (const [a, b] of [[marca, jogou], [jogou, marca]]) expect(juntar(a, b).guardado.dias).toStrictEqual([{ dia: HOJE, em: 5 }])
    expect(ler(JSON.stringify(backup(marca))).guardado).toEqual(marca)
  })
  it('leitura de hoje que ganha a data antiga do backup deixa o dia de vez: desfazer outra marca não o tira', () => {
    const [manha, antiga] = [AGORA - 3_600_000, AGORA - 6 * DIA]
    const dias = [{ dia: HOJE, em: manha, soMarcas: true as const }]
    for (const [hoje, antes] of [
      [so({ dias, leituras: [{ cap: 'PSA.117', em: manha }] }), so({ leituras: [{ cap: 'PSA.117', em: antiga }] })],
      [so({ dias, lidosNoPlano: [{ plano: 'nt90', t: 'MAT.1', em: manha }] }), so({ lidosNoPlano: [{ plano: 'nt90', t: 'MAT.1', em: antiga }] })],
    ])
      for (const r of [juntar(hoje, antes).guardado, juntar(antes, hoje).guardado]) {
        expect(r.dias).toStrictEqual([{ dia: HOJE, em: manha }])
        expect(diferencas(r, juntar(r, hoje).guardado)).toEqual([])
      }
    expect(juntar(so({ dias, leituras: [{ cap: 'PSA.117', em: manha }] }), so({ leituras: [{ cap: 'PSA.1', em: antiga }] })).guardado.dias).toStrictEqual(dias)
  })
  it('capítulo lido guarda a data mais antiga', () => {
    const [a, b] = [5, 9].map((em) => so({ leituras: [{ cap: 'JHN.3', em }] }))
    expect(juntar(a, b).guardado).toEqual(a)
    expect(juntar(b, a).guardado).toEqual(a)
  })
  it('anotações diferentes viram uma, com a mais antiga primeiro', () => {
    expect(texto('daqui', 'do backup')).toBe('daqui\n\ndo backup')
    expect(texto('daqui', 'do backup', [2, 1])).toBe('do backup\n\ndaqui')
    expect(juntar(nota('a', 3), nota('b', 7)).guardado.notas[0].em).toBe(7)
  })
  it('não repete quando uma já contém a outra', () => {
    expect(texto('uma ideia', 'uma ideia')).toBe('uma ideia')
    expect(texto('uma ideia e outra', 'uma ideia')).toBe('uma ideia e outra')
    expect(texto('uma ideia', 'uma ideia e outra')).toBe('uma ideia e outra')
  })
  it('repetir o mesmo backup não muda nada', () => {
    const aqui = so({
      marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: 1 }, { ref: 'GEN.1.1', cor: 'azul', em: 2 }],
      notas: [{ ref: 'ROM.8.28', texto: 'outra', em: AGORA }],
      leituras: [{ cap: 'JHN.3', em: AGORA }],
    })
    const um = juntar(aqui, cheio).guardado
    expect(diferencas(aqui, um).length).toBeGreaterThan(0)
    expect(diferencas(um, juntar(um, cheio).guardado)).toEqual([])
  })
  it('dois aparelhos que trocam backups chegam ao mesmo lugar', () => {
    const [a, b] = [nota('primeira', 1), nota('segunda', 2)]
    const um = juntar(a, b).guardado
    const dois = juntar(b, a).guardado
    expect(um).toEqual(dois)
    expect(juntar(um, dois).guardado).toEqual(um)
  })
  it('se não couber, não corta: fica a do aparelho, e a outra é devolvida inteira', () => {
    const [a, b] = ['a', 'b'].map((x) => nota(x.repeat(NOTA_MAX - 100)))
    const r = juntar(a, b)
    expect(r.guardado).toEqual(a)
    expect(r.naoCouberam).toEqual(b.notas)
    const justo = juntar(nota('a'.repeat(NOTA_MAX - 3)), nota('b'))
    expect(justo.guardado.notas[0].texto).toHaveLength(NOTA_MAX)
    expect(justo.naoCouberam).toEqual([])
  })
})

describe('no aparelho', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    vi.stubGlobal('localStorage', memoria())
    vi.stubGlobal('document', { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null })
    await Promise.all(banco.tables.map((t) => t.clear()))
    mudarAjustes(PADRAO)
  })
  const memoria = () => {
    const m = new Map<string, string>()
    return {
      get length() {
        return m.size
      },
      key: (i: number) => [...m.keys()][i],
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => m.set(k, v),
      removeItem: (k: string) => m.delete(k),
    }
  }
  const lido = (g = cheio) => ler(JSON.stringify(backup(g)))
  const temAqui = { ref: 'GEN.1.1', cor: 'azul', em: ontem } as const

  it('junta com o que já existe, e desfaz', async () => {
    await banco.marcacoes.add({ ...temAqui })
    const desfazer = await importar(lido(), 'juntar')
    expect((await lerGuardado()).marcacoes).toHaveLength(3)
    expect((await lerGuardado()).notas).toEqual(cheio.notas)
    await desfazer!()
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ...temAqui }] }))
  })
  it('desfazer não leva o que a pessoa fez depois', async () => {
    const desfazer = await importar(lido(), 'juntar')
    await banco.marcacoes.put({ ref: 'JHN.3.16', cor: 'rosa', em: AGORA })
    await banco.favoritos.add({ ref: 'GEN.1.1', em: AGORA })
    await desfazer!()
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: AGORA }], favoritos: [{ ref: 'GEN.1.1', em: AGORA }] }))
  })
  it('substitui tudo, e desfaz', async () => {
    await banco.marcacoes.add({ ...temAqui })
    const desfazer = await importar(lido(), 'substituir')
    expect(diferencas(await lerGuardado(), cheio)).toEqual([])
    expect(lerAjustes().tema).toBe('escuro')
    await desfazer!()
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ...temAqui }] }))
    expect(lerAjustes()).toEqual(PADRAO)
  })
  it('se falhar no meio, nada muda', async () => {
    await banco.marcacoes.add({ ...temAqui })
    const quebra = () => {
      throw new Error('disco cheio')
    }
    banco.leituras.hook('creating', quebra)
    await expect(importar(lido(), 'substituir')).rejects.toThrow()
    await expect(importar(lido(), 'juntar')).rejects.toThrow()
    banco.leituras.hook('creating').unsubscribe(quebra)
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ...temAqui }] }))
    expect(lerAjustes()).toEqual(PADRAO)
  })
  it('ajustes do backup só entram ao juntar se a pessoa não mudou os daqui', async () => {
    await importar(lido(), 'juntar')
    expect(lerAjustes().tema).toBe('escuro')
    mudarAjustes({ tema: 'claro', letra: 26 })
    await importar(lido(), 'juntar')
    expect(lerAjustes()).toMatchObject({ tema: 'claro', letra: 26 })
  })
  it('um backup do tempo da versão que saiu deixa o aviso da troca à espera, a não ser que a pessoa já o tenha fechado', async () => {
    const saiu = () => localStorage.getItem('graoagrao.versaoQueSaiu')
    await importar(lido(), 'juntar')
    expect(saiu()).toBeNull()
    const antigo = ler(arquivo((b) => Object.assign(b.dados.ajustes, { versao: 'blivre' })))
    await importar(antigo, 'juntar')
    expect(saiu()).toBe('falta')
    localStorage.setItem('graoagrao.versaoQueSaiu', 'viu')
    await importar(antigo, 'substituir')
    expect(saiu()).toBe('viu')
  })
  it('apaga tudo, e desfaz', async () => {
    await importar(lido(), 'substituir')
    // Uma anotação que não chegou a ser guardada também é da pessoa: sem isto, ela voltaria ao abrir o app de novo.
    const rascunho = 'graoagrao.rascunho.aba.JHN.3'
    localStorage.setItem(rascunho, 'x')
    const desfazer = await apagarTudo()
    expect(await lerGuardado()).toEqual(NADA)
    expect(lerAjustes()).toEqual(PADRAO)
    expect(localStorage.getItem(rascunho)).toBeNull()
    await desfazer!()
    expect(localStorage.getItem(rascunho)).toBe('x')
    expect(diferencas(await lerGuardado(), cheio)).toEqual([])
    expect(lerAjustes().tema).toBe('escuro')
  })

  it('apagar ou trazer de novo o que já foi não tem Desfazer: ele tomaria o lugar do primeiro', async () => {
    await importar(lido(), 'substituir')
    expect(await importar(lido(), 'juntar')).toBeNull()
    expect(await importar(lido(), 'substituir')).toBeNull()
    expect(await apagarTudo()).not.toBeNull()
    expect(await apagarTudo()).toBeNull()
  })
  it('apagar tudo leva os nomes do grupo e os jogos pela metade, e desfazer traz de volta o que a pessoa não refez', async () => {
    vi.stubGlobal('sessionStorage', memoria())
    const da = { pronto: '1', convite: '5', versaoQueSaiu: 'viu' }
    for (const [k, v] of Object.entries(da)) localStorage.setItem(`graoagrao.${k}`, v)
    localStorage.setItem('de-outro-app', 'x')
    localStorage.setItem('graoagrao.grupo', '{"nomes":["Joana"]}')
    sessionStorage.setItem('graoagrao.quiz', '1')
    sessionStorage.setItem('graoagrao.plano', '2')
    soNaMemoria.set('graoagrao.grupo', 'sem espaço')
    const desfazer = await apagarTudo()
    expect(['grupo', 'pronto', 'convite', 'versaoQueSaiu'].map((k) => localStorage.getItem(`graoagrao.${k}`))).toEqual([null, '1', '5', 'viu'])
    expect(localStorage.getItem('de-outro-app')).toBe('x')
    expect([sessionStorage.length, soNaMemoria.size]).toEqual([0, 0])
    sessionStorage.setItem('graoagrao.quiz', 'nova')
    await desfazer!()
    expect([localStorage.getItem('graoagrao.grupo'), sessionStorage.getItem('graoagrao.quiz'), sessionStorage.getItem('graoagrao.plano'), soNaMemoria.get('graoagrao.grupo')]).toEqual(['{"nomes":["Joana"]}', 'nova', '2', 'sem espaço'])
    soNaMemoria.clear()
  })

  describe('entrega o arquivo', () => {
    const baixados: string[] = []
    const celular = (share: (d: ShareData) => Promise<void>, aceita = true) => {
      vi.stubGlobal('navigator', { canShare: () => aceita, share: vi.fn(share) })
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse') }))
    }
    beforeEach(() => {
      baixados.length = 0
      vi.stubGlobal('navigator', {})
      vi.stubGlobal('document', { createElement: () => ({ click() { baixados.push(this.download) }, download: '' }) })
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    })
    it('baixa onde não dá para compartilhar', async () => {
      expect(await guardarArquivo(cheio)).toBe('baixado')
      expect(baixados).toEqual([nomeDoArquivo()])
    })
    it('no celular, compartilha o arquivo certo', async () => {
      let foi: File | undefined
      celular(async (d) => void (foi = d.files?.[0]))
      expect(await guardarArquivo(cheio)).toBe('enviado')
      expect(foi?.name).toBe(nomeDoArquivo())
      expect(lerBackup(await foi!.text()).guardado).toEqual(cheio)
      expect(baixados).toEqual([])
    })
    it('se a pessoa cancelar, não baixa nada', async () => {
      celular(() => Promise.reject(new DOMException('', 'AbortError')))
      expect(await guardarArquivo(cheio)).toBe('cancelado')
      expect(baixados).toEqual([])
    })
    it('se o celular recusar o arquivo, baixa', async () => {
      celular(() => Promise.reject(new DOMException('', 'NotAllowedError')))
      expect(await guardarArquivo(cheio)).toBe('baixado')
      celular(async () => {}, false)
      expect(await guardarArquivo(cheio)).toBe('baixado')
    })
  })
})
