/** Reloj inyectable: las pruebas controlan el tiempo sin esperar (vencimientos y bloqueos). */
export type Clock = () => Date

export const systemClock: Clock = () => new Date()
