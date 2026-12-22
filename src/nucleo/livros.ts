export type Testamento = 'AT' | 'NT'
export type Grupo = 'Lei' | 'História' | 'Poesia e sabedoria' | 'Profetas' | 'Evangelhos' | 'Atos' | 'Cartas' | 'Apocalipse'

export interface InfoLivro {
  id: string
  nome: string
  /** Como se diz com número: "Salmo 23". */
  singular: string
  abrev: string
  /** Outras formas de escrever, sem acento e sem espaço. */
  apelidos: string[]
  testamento: Testamento
  grupo: Grupo
}

const linhas: [string, string, string, string, Grupo][] = [
  ['GEN', 'Gênesis', 'Gn', 'gen gene', 'Lei'],
  ['EXO', 'Êxodo', 'Êx', 'exo exod', 'Lei'],
  ['LEV', 'Levítico', 'Lv', 'lev', 'Lei'],
  ['NUM', 'Números', 'Nm', 'num nu', 'Lei'],
  ['DEU', 'Deuteronômio', 'Dt', 'deut deu', 'Lei'],
  ['JOS', 'Josué', 'Js', 'jos', 'História'],
  ['JDG', 'Juízes', 'Jz', 'jui juiz', 'História'],
  ['RUT', 'Rute', 'Rt', 'rut', 'História'],
  ['1SA', '1 Samuel', '1Sm', '1sam 1sa', 'História'],
  ['2SA', '2 Samuel', '2Sm', '2sam 2sa', 'História'],
  ['1KI', '1 Reis', '1Rs', '1re 1rei', 'História'],
  ['2KI', '2 Reis', '2Rs', '2re 2rei', 'História'],
  ['1CH', '1 Crônicas', '1Cr', '1cro 1cron', 'História'],
  ['2CH', '2 Crônicas', '2Cr', '2cro 2cron', 'História'],
  ['EZR', 'Esdras', 'Ed', 'esd', 'História'],
  ['NEH', 'Neemias', 'Ne', 'nee neem', 'História'],
  ['EST', 'Ester', 'Et', 'est', 'História'],
  ['JOB', 'Jó', 'Jó', '', 'Poesia e sabedoria'],
  ['PSA', 'Salmos', 'Sl', 'sal salm salmo psalmo', 'Poesia e sabedoria'],
  ['PRO', 'Provérbios', 'Pv', 'pro prov pr proverbio', 'Poesia e sabedoria'],
  ['ECC', 'Eclesiastes', 'Ec', 'ecl ecles', 'Poesia e sabedoria'],
  ['SNG', 'Cântico dos Cânticos', 'Ct', 'cant cantico canticos cantares cantaresdesalomao', 'Poesia e sabedoria'],
  ['ISA', 'Isaías', 'Is', 'isa', 'Profetas'],
  ['JER', 'Jeremias', 'Jr', 'jer jere', 'Profetas'],
  ['LAM', 'Lamentações', 'Lm', 'lam lament lamentacoesdejeremias', 'Profetas'],
  ['EZK', 'Ezequiel', 'Ez', 'eze ezeq', 'Profetas'],
  ['DAN', 'Daniel', 'Dn', 'dan', 'Profetas'],
  ['HOS', 'Oseias', 'Os', 'ose', 'Profetas'],
  ['JOL', 'Joel', 'Jl', 'joe', 'Profetas'],
  ['AMO', 'Amós', 'Am', 'amo', 'Profetas'],
  ['OBA', 'Obadias', 'Ob', 'oba obad abdias', 'Profetas'],
  ['JON', 'Jonas', 'Jn', 'jon', 'Profetas'],
  ['MIC', 'Miqueias', 'Mq', 'miq miqu', 'Profetas'],
  ['NAM', 'Naum', 'Na', 'nau', 'Profetas'],
  ['HAB', 'Habacuque', 'Hc', 'hab habac habacuc', 'Profetas'],
  ['ZEP', 'Sofonias', 'Sf', 'sof', 'Profetas'],
  ['HAG', 'Ageu', 'Ag', 'age', 'Profetas'],
  ['ZEC', 'Zacarias', 'Zc', 'zac', 'Profetas'],
  ['MAL', 'Malaquias', 'Ml', 'mal malaq', 'Profetas'],
  ['MAT', 'Mateus', 'Mt', 'mat mate', 'Evangelhos'],
  ['MRK', 'Marcos', 'Mc', 'mar marc mr', 'Evangelhos'],
  ['LUK', 'Lucas', 'Lc', 'luc luca', 'Evangelhos'],
  ['JHN', 'João', 'Jo', 'joa', 'Evangelhos'],
  ['ACT', 'Atos', 'At', 'ato atosdosapostolos', 'Atos'],
  ['ROM', 'Romanos', 'Rm', 'rom roma', 'Cartas'],
  ['1CO', '1 Coríntios', '1Co', '1cor 1corin', 'Cartas'],
  ['2CO', '2 Coríntios', '2Co', '2cor 2corin', 'Cartas'],
  ['GAL', 'Gálatas', 'Gl', 'gal', 'Cartas'],
  ['EPH', 'Efésios', 'Ef', 'efe efes', 'Cartas'],
  ['PHP', 'Filipenses', 'Fp', 'fil fili filip flp', 'Cartas'],
  ['COL', 'Colossenses', 'Cl', 'col colos', 'Cartas'],
  ['1TH', '1 Tessalonicenses', '1Ts', '1tes 1tess', 'Cartas'],
  ['2TH', '2 Tessalonicenses', '2Ts', '2tes 2tess', 'Cartas'],
  ['1TI', '1 Timóteo', '1Tm', '1tim 1ti', 'Cartas'],
  ['2TI', '2 Timóteo', '2Tm', '2tim 2ti', 'Cartas'],
  ['TIT', 'Tito', 'Tt', 'tit ti', 'Cartas'],
  ['PHM', 'Filemom', 'Fm', 'film filem filemon flm', 'Cartas'],
  ['HEB', 'Hebreus', 'Hb', 'heb hebr', 'Cartas'],
  ['JAS', 'Tiago', 'Tg', 'tia tiag', 'Cartas'],
  ['1PE', '1 Pedro', '1Pe', '1ped 1pd', 'Cartas'],
  ['2PE', '2 Pedro', '2Pe', '2ped 2pd', 'Cartas'],
  ['1JN', '1 João', '1Jo', '1joa', 'Cartas'],
  ['2JN', '2 João', '2Jo', '2joa', 'Cartas'],
  ['3JN', '3 João', '3Jo', '3joa', 'Cartas'],
  ['JUD', 'Judas', 'Jd', 'jud', 'Cartas'],
  ['REV', 'Apocalipse', 'Ap', 'apo apoc apocalipce', 'Apocalipse'],
]

export const LIVROS: readonly InfoLivro[] = linhas.map(([id, nome, abrev, apelidos, grupo], i) => ({
  id,
  nome,
  singular: id === 'PSA' ? 'Salmo' : nome,
  abrev,
  apelidos: apelidos ? apelidos.split(' ') : [],
  testamento: i < 39 ? 'AT' : 'NT',
  grupo,
}))

const porId = new Map(LIVROS.map((l, i) => [l.id, { livro: l, ordem: i }]))

export const infoLivro = (id: string): InfoLivro | undefined => porId.get(id)?.livro
export const ordemLivro = (id: string): number => porId.get(id)?.ordem ?? -1

export const NOME_TESTAMENTO: Record<Testamento, string> = { AT: 'Antigo Testamento', NT: 'Novo Testamento' }
