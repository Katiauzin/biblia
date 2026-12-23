import css from './Codigo.module.css'

/** O código da sala, grande, uma letra em cada retalho. O leitor de tela diz letra por letra. */
export const Codigo = ({ codigo }: { codigo: string }) => (
  <div className={css.codigo} role="img" aria-label={`Código da sala: ${[...codigo].join(' ')}`}>
    {[...codigo].map((l, i) => (
      <span key={i} className={css.letra}>
        {l}
      </span>
    ))}
  </div>
)
