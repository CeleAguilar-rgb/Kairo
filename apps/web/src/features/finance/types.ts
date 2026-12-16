import type {
  CardColor,
  CardKind,
  CategoryColor,
  CategoryIcon,
  CategoryKind,
  DebtKind,
  MembershipCadence,
  MembershipChargeStatus,
  MembershipStatus,
  MonthKey,
  TransactionKind,
} from '@kairo/shared'

import type { IsoDate } from '@/lib/dates'

// Tablas de docs/guides/data-model.md (camelCase). Dinero siempre en centavos enteros + currency (regla 7).
// De la tarjeta solo alias y últimos 4 dígitos (regla 9).
export type { CardColor, CardKind, CategoryColor, CategoryKind, DebtKind, MembershipCadence, MembershipStatus, MonthKey, TransactionKind }

// Una quincena: `AAAA-MM-1` (del 1 al 15) o `AAAA-MM-2` (del 16 al fin de mes). Decisión #68.
export type PeriodKey = string

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  debit: 'Débito',
  credit: 'Crédito',
  cash: 'Efectivo',
}

// Tarjeta o cuenta con la que se paga. El efectivo no lleva números ni corte.
export type PaymentCard = {
  id: string
  name: string
  kind: CardKind
  last4: string | null
  color: CardColor
  // Solo crédito: día de corte y día límite de pago.
  cutDay: number | null
  dueDay: number | null
}

// El ícono de una categoría: una clave, no un dibujo (finance-meta.ts guarda el trazo de cada una).
export type CategoryIconKey = CategoryIcon

export type Category = {
  id: string
  // Solo las categorías que la API crea sola la traen ('other' es "Otros", la que no se puede borrar); las
  // que agrega la persona son null. No es el id: ese es un uuid distinto por persona.
  key: string | null
  name: string
  kind: CategoryKind
  color: CategoryColor
  icon: CategoryIconKey
  // Solo gastos: lo que se quiere gastar al mes. null = sin límite.
  limitCents: number | null
}

export type Transaction = {
  id: string
  kind: TransactionKind
  amountCents: number
  currency: string
  concept: string
  note: string
  occurredOn: IsoDate
  categoryId: string | null
  cardId: string | null
  savingId: string | null
  debtId: string | null
  membershipId: string | null
  repeatMonthly: boolean
  // Compra con tarjeta de crédito: cuenta como gasto pero no baja "Te queda".
  onCredit?: boolean
  // "Ya la pagué": con qué cuenta se pagó al momento esta compra con la de crédito.
  paidWithCardId?: string | null
  // Meses sin intereses de una compra a crédito.
  installments?: number | null
  // Solo 'transfer': la cuenta a la que llega el dinero.
  toCardId?: string | null
}

export type SavingGoal = {
  id: string
  name: string
  targetCents: number
  dueOn: IsoDate | null
}

export type Debt = {
  id: string
  name: string
  kind: DebtKind
  totalCents: number
  annualInterestPct: number | null
  monthlyPaymentCents: number | null
  nextPaymentOn: IsoDate | null
  // La deuda de una tarjeta de crédito: sube con las compras y su pago sale en "Próximos pagos".
  cardId?: string | null
}

// Lo que se debe en una tarjeta de crédito y, si tiene pago por mes, cuándo toca.
export type CardDebt = {
  cardId: string
  debtId: string
  name: string
  owedCents: number
  monthlyPaymentCents: number | null
  // Lo que toca pagar en `dueOn`: lo de cada mes más las compras a meses que sigan corriendo.
  paymentCents?: number
  dueOn: IsoDate | null
}

// Lo guardado de una membresía. El próximo cobro NO se guarda: se calcula al leer, con el día de cobro.
export type MembershipRecord = {
  id: string
  name: string
  amountCents: number
  currency: string
  cadence: MembershipCadence
  // Mensual y anual: el día del mes. Semanal: null.
  chargeDay: number | null
  // Solo anual: 1 a 12.
  chargeMonth: number | null
  // Solo semanal: 0 = domingo … 6 = sábado.
  chargeWeekday: number | null
  cardId: string | null
  notify: boolean
  status: MembershipStatus
  // Días de cobro ya pagados o cancelados, de ayer en adelante. Opcional: la API desplegada puede no mandarlo aún.
  settledOn?: IsoDate[]
}

// Una membresía como la leen Inicio, Agenda y Finanzas: con su tarjeta y su próximo cobro ya resueltos.
export type Membership = {
  id: string
  name: string
  amountCents: number
  currency: string
  cadence: MembershipCadence
  // Siempre un día del mes: en las semanales es el del próximo cobro.
  chargeDay: number
  chargeMonth: number | null
  chargeWeekday: number | null
  nextChargeOn: IsoDate
  // Ya hay un cobro de hoy o de más adelante pagado (o cancelado): no se ofrece "Ya la pagué" otra vez.
  settled: boolean
  card: PaymentCard | null
  notify: boolean
  status: MembershipStatus
}

// --- Lo que devuelve la API (hechos crudos) -------------------------------------------------------------

// Un ahorro como lo devuelve la API: lo guardado, más lo ahorrado hasta hoy (suma de TODOS sus movimientos,
// no solo de los que se descargan).
export type SavingRecord = SavingGoal & { savedCents: number }

// Una deuda con lo pagado hasta hoy y el día de su último pago (de los movimientos de esa deuda).
export type DebtRecord = Debt & { paidCents: number; lastPaymentOn: IsoDate | null }

// Todo lo que leen las cinco pestañas (`GET /finance/records`): las filas tal cual. Los totales del mes, el
// presupuesto, la gráfica y los textos los arma api.ts con estas filas (decisión #38).
export type FinanceRecords = {
  cards: PaymentCard[]
  // Las tarjetas que se borraron: los movimientos viejos siguen diciendo con cuál se pagaron.
  archivedCards: PaymentCard[]
  categories: Category[]
  // Del más nuevo al más viejo, desde el inicio de la ventana de 6 meses.
  transactions: Transaction[]
  savings: SavingRecord[]
  debts: DebtRecord[]
  memberships: MembershipRecord[]
  budgetAlerts: { at80: boolean; overLimit: boolean }
  // Lo que te quedaba antes del primer día de `transactions` (ingresos − gastos − ahorro − pagos de deuda de
  // todo lo anterior). Con eso y los movimientos se arma lo que pasa de un mes a otro (decisión #65).
  openingBalanceCents: number
  // Cuánto se trae en efectivo. null = todavía no tiene cuenta de efectivo.
  cashBalanceCents?: number | null
}

// Lo mínimo que leen Inicio, la Agenda y Membresías (`GET /finance/memberships`).
export type MembershipsData = { cards: PaymentCard[]; memberships: MembershipRecord[]; charges: MembershipCharge[]; cardDebts: CardDebt[] }

// Un cobro que ya llegó y cómo quedó. Solo 'paid' cuenta como gasto.
export type MembershipCharge = {
  id: string
  membershipId: string
  name: string
  cardId: string | null
  dueOn: IsoDate
  amountCents: number
  currency: string
  status: MembershipChargeStatus
}

// --- Lo que arma api.ts para cada pantalla ----------------------------------------------------------

export type MonthTotals = {
  incomeCents: number
  expenseCents: number
  // Lo apartado a ahorros en la quincena, menos lo que se retiró.
  savedCents: number
  debtPaidCents: number
  // Lo que traías de las quincenas anteriores (puede ser negativo). 0 en los totales de un mes suelto.
  carriedCents: number
  // Lo que te queda: lo que traías + ingresos − gastos − ahorro − pagos de deuda.
  leftCents: number
}

export type PeriodBar = {
  period: PeriodKey
  label: string
  incomeCents: number
  expenseCents: number
  leftCents: number
  // La quincena que se está viendo.
  selected: boolean
}

export type BudgetState = 'none' | 'ok' | 'warn' | 'over'

export type BudgetRow = {
  category: Category
  spentCents: number
  limitCents: number | null
  state: BudgetState
}

export type SavingView = SavingGoal & {
  savedCents: number
  // "Meta: marzo 2027" o "Sin fecha meta".
  dueText: string
  // "Aparta $760 al mes para llegar".
  tip: string
}

export type DebtView = Debt & {
  paidCents: number
  leftCents: number
  // Cuando ya se liquidó: el día del último pago.
  paidOffOn: IsoDate | null
  // "Tarjeta", "Pago mínimo $600".
  chips: string[]
  // "próximo pago 20 oct" o "sin fecha fija".
  nextText: string
}

export type ChargeRow = {
  id: string
  name: string
  amountCents: number
  currency: string
  nextChargeOn: IsoDate
  card: PaymentCard | null
}

// Los colores de la barra "¿En qué se fue?": van por lugar (el mayor gasto primero), no por categoría.
export type ShareTone = 'ink' | 'strong' | 'accent' | 'rose' | 'sand'

export type CategoryShare = {
  id: string
  name: string
  tone: ShareTone
  spentCents: number
  percent: number
}

export type FinanceSummary = {
  period: PeriodKey
  isCurrentPeriod: boolean
  totals: MonthTotals
  // La línea gris bajo cada cifra: "Sueldo y trabajo extra", "Fondo de emergencia", "Van 16 días; quedan 15".
  notes: { income: string; saved: string; left: string }
  bars: PeriodBar[]
  budget: BudgetRow[]
  savings: SavingView[]
  debts: DebtView[]
  charges: ChargeRow[]
  moves: Transaction[]
  shares: CategoryShare[]
  // Para mostrar cada movimiento: tarjeta, categoría, ahorro y deuda por id.
  lookup: FinanceLookup
}

// Lo que hace falta para escribir el texto de un movimiento ("Comida fuera · Débito ••4417").
export type FinanceLookup = {
  categories: Category[]
  cards: PaymentCard[]
}

export type MovementsView = {
  period: PeriodKey
  transactions: Transaction[]
  lookup: FinanceLookup
  // Opciones del formulario: las cuentas vivas (no las borradas), los ahorros y las deudas (con lo que falta).
  cards: PaymentCard[]
  savings: SavingGoal[]
  debts: DebtView[]
}

export type CashView = {
  // null = todavía no ha dicho cuánto trae.
  balanceCents: number | null
  // Lo que entró o salió en efectivo, del más nuevo al más viejo.
  transactions: Transaction[]
  lookup: FinanceLookup
  cashCardId: string | null
  debitCards: PaymentCard[]
}

export type SavingsDebtsView = {
  savings: SavingView[]
  debts: DebtView[]
  savedTotalCents: number
  debtLeftCents: number
}

export type CardView = PaymentCard & {
  membershipCount: number
  // Lo que suman sus membresías activas al mes.
  monthlyCents: number
}

export type MembershipsView = {
  cards: CardView[]
  memberships: Membership[]
  charges: MembershipCharge[]
  cardDebts: CardDebt[]
  monthlyCents: number
  activeCount: number
}

export type BudgetView = {
  // La quincena del presupuesto (la actual).
  period: PeriodKey
  rows: BudgetRow[]
  spentCents: number
  plannedCents: number
  // "Van 8 de 15 días · gastaste el 33% de lo planeado".
  progressText: string
  alerts: { at80: boolean; overLimit: boolean }
  lookup: FinanceLookup
}
