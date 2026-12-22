import css from './Fio.module.css'

/** O fio colorido que passa quando a pessoa acerta. */
export const Fio = ({ noTopo }: { noTopo?: boolean }) => <span className={`${css.fio} ${noTopo ? css.noTopo : ''}`} aria-hidden="true" />
