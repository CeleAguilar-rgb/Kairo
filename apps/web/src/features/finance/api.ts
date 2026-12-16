import 'server-only'

import { FALLBACK_CATEGORY_KEY, FINANCE_MONTHS_BACK } from '@kairo/shared'
import { cache } from 'react'

import { api } from '@/lib/api-client'
import type { IsoDate } from '@/lib/dates'
import { DEMO_MODE } from '@/lib/demo'
import { getMockContext, type MockContext } from '@/lib/mock/context'

import {
  budgetProgressText,
  budgetRatio,
  budgetRows,
  budgetTotals,
  categoryShares,
  clampPeriod,
  debtView,
  incomeSourcesText,
  leftNote,
  monthOf,
  monthStartOf,
  monthlyEquivalentCents,
  oldestPeriod,
  periodBars,
  periodOf,
  periodProgress,
  periodWindow,
  savedTargetsText,
  savingView,
  shiftMonth,
  toMembership,
  totalsWithCarry,
  transactionsOfPeriod,
} from './finance-utils'
import { buildFinanceSeed } from './mock'
import type {
  BudgetRow,
  BudgetView,
  CardDebt,
  CardView,
  CashView,
  ChargeRow,
  FinanceRecords,
  FinanceSummary,
  Membership,
  MembershipsData,
  MembershipsView,
  PeriodKey,
  MovementsView,
  PaymentCard,
  SavingsDebtsView,
} from './types'

// Las lecturas de Finanzas. La API devuelve hechos crudos (decisión #38, igual que Agenda y Día a día): las
// filas tal cual y, de ahorros y deudas, lo ahorrado y lo pagado ya sumados (un SUM sobre todos sus
// movimientos). Cada función de aquí arma con eso lo que necesita una pestaña (totales, filas de presupuesto,
// textos de avance, gráfica de 6 meses) con la lógica de finance-utils.ts, que no se duplica en el servidor.
// Modo demo (lib/demo.ts): no hay Supabase ni API, se arma la semilla de datos de ejemplo (mock.ts).

// Lo que leen las cinco pestañas. `from` es el primer día de la ventana de 6 meses: la API no manda los
// movimientos más viejos (ninguna pantalla los usa). `cache` hace que Resumen, Movimientos y el resto compartan
// UNA sola petición dentro de la misma página.
const loadRecords = cache(async (from: IsoDate): Promise<FinanceRecords> => {
  const records = DEMO_MODE ? buildFinanceSeed(await getMockContext()) : await api.get<FinanceRecords>(`/finance/records?from=${from}`)
  return { ...records, categories: otherFirst(records.categories) }
})

// "Otros" (la categoría de respaldo) va siempre al inicio de la lista; el resto conserva su orden. Así, al
// agregar categorías nuevas, "Otros" no queda en medio.
function otherFirst(categories: FinanceRecords['categories']): FinanceRecords['categories'] {
  return [...categories.filter((category) => category.key === FALLBACK_CATEGORY_KEY), ...categories.filter((category) => category.key !== FALLBACK_CATEGORY_KEY)]
}

async function loadFinance(): Promise<{ world: FinanceRecords; ctx: MockContext }> {
  const ctx = await getMockContext()
  const from = monthStartOf(shiftMonth(monthOf(ctx.today), -FINANCE_MONTHS_BACK))
  return { world: await loadRecords(from), ctx }
}

// Lo mínimo que leen Inicio ("Próximos pagos"), la Agenda y Membresías: las membresías y sus tarjetas, sin
// bajar ningún movimiento.
const loadMemberships = cache(async (): Promise<MembershipsData> => {
  if (DEMO_MODE) {
    const seed = buildFinanceSeed(await getMockContext())
    return { cards: seed.cards, memberships: seed.memberships, charges: [], cardDebts: [] }
  }
  return api.get<MembershipsData>('/finance/memberships')
})

// Todas las cuentas que un movimiento puede nombrar: las vivas y las que se borraron (los movimientos viejos
// siguen diciendo con cuál se pagaron).
const allCards = (world: FinanceRecords): PaymentCard[] => [...world.cards, ...world.archivedCards]

// La quincena que se está viendo (la de la dirección, recortada) y los límites para las flechas.
export async function getFinancePeriod(raw?: string): Promise<{ period: PeriodKey; current: PeriodKey; oldest: PeriodKey; today: IsoDate }> {
  const ctx = await getMockContext()
  return { period: clampPeriod(raw, ctx.today), current: periodOf(ctx.today), oldest: oldestPeriod(ctx.today), today: ctx.today }
}

// Los cobros que vienen, del más próximo al más lejano, solo de las membresías activas. Los leen Inicio
// ("Próximos pagos"), la Agenda y la pestaña Membresías.
export async function listUpcomingPayments(): Promise<Membership[]> {
  const [{ cards, memberships }, ctx] = await Promise.all([loadMemberships(), getMockContext()])
  return memberships
    .filter((record) => record.status === 'active')
    .map((record) => toMembership(record, cards, ctx.today))
    .sort((a, b) => a.nextChargeOn.localeCompare(b.nextChargeOn))
}

// Los presupuestos principales de la quincena en curso, para Inicio: hasta 3 categorías con límite, primero las que
// más cerca van de gastarlo.
export async function listMainBudgets(): Promise<BudgetRow[]> {
  const { world, ctx } = await loadFinance()
  return budgetRows(world.categories, transactionsOfPeriod(world.transactions, periodOf(ctx.today)))
    .filter((row) => row.limitCents !== null && row.limitCents > 0)
    .sort((a, b) => budgetRatio(b.spentCents, b.limitCents) - budgetRatio(a.spentCents, a.limitCents))
    .slice(0, 3)
}

// Resumen: las cifras de la quincena, la gráfica de 12 quincenas y un vistazo de presupuesto, ahorros, deudas,
// cobros y movimientos.
export async function getFinanceSummary(raw?: string): Promise<FinanceSummary> {
  const { world, ctx } = await loadFinance()
  const current = periodOf(ctx.today)
  const period = clampPeriod(raw, ctx.today)
  const isCurrentPeriod = period === current

  const periodTransactions = transactionsOfPeriod(world.transactions, period)
  const rows = budgetRows(world.categories, periodTransactions)

  const charges: ChargeRow[] = world.memberships
    .filter((record) => record.status === 'active')
    .map((record) => toMembership(record, world.cards, ctx.today))
    .sort((a, b) => a.nextChargeOn.localeCompare(b.nextChargeOn))
    .slice(0, 4)
    .map((membership) => ({
      id: membership.id,
      name: membership.name,
      amountCents: membership.amountCents,
      currency: membership.currency,
      nextChargeOn: membership.nextChargeOn,
      card: membership.card,
    }))

  const { done, left } = periodProgress(period, ctx.today)
  // "Te queda" suma lo que sobró de las quincenas anteriores (decisiones #65 y #68).
  // `?? 0`: si la API desplegada todavía no manda el campo, "Te queda" no sale como NaN (solo sin lo de antes).
  const totals = totalsWithCarry(period, world.transactions, world.openingBalanceCents ?? 0)
  const daysText = isCurrentPeriod ? `Van ${done} ${done === 1 ? 'día' : 'días'}; quedan ${left}` : 'Quincena cerrada'
  return {
    period,
    isCurrentPeriod,
    totals,
    notes: {
      income: incomeSourcesText(periodTransactions, world.categories),
      saved: savedTargetsText(periodTransactions, world.savings),
      left: leftNote(totals.carriedCents, period, daysText),
    },
    bars: periodBars(periodWindow(ctx.today), world.transactions, period),
    budget: rows.filter((row) => row.limitCents !== null).slice(0, 5),
    savings: world.savings.map((goal) => savingView(goal, world.transactions, ctx.today)).slice(0, 2),
    debts: world.debts
      .map(debtView)
      .filter((debt) => debt.leftCents > 0)
      .slice(0, 2),
    charges,
    moves: periodTransactions.slice(0, 5),
    shares: categoryShares(rows),
    lookup: { categories: world.categories, cards: allCards(world) },
  }
}

// Movimientos: los de una quincena y lo que hace falta para escribir uno nuevo.
export async function getMovements(raw?: string): Promise<MovementsView> {
  const { world, ctx } = await loadFinance()
  const period = clampPeriod(raw, ctx.today)
  return {
    period,
    transactions: transactionsOfPeriod(world.transactions, period),
    lookup: { categories: world.categories, cards: allCards(world) },
    cards: world.cards,
    savings: world.savings,
    debts: world.debts.map(debtView),
  }
}

// Efectivo: cuánto se trae y lo que se ha movido en efectivo (de la ventana de 6 meses, los últimos 40).
export async function getCash(): Promise<{ view: CashView; today: IsoDate }> {
  const { world, ctx } = await loadFinance()
  const cashIds = new Set(allCards(world).filter((card) => card.kind === 'cash').map((card) => card.id))
  const touches = world.transactions.filter((item) => (item.paidWithCardId ? cashIds.has(item.paidWithCardId) : Boolean(item.cardId && cashIds.has(item.cardId)) || Boolean(item.toCardId && cashIds.has(item.toCardId))))
  return {
    today: ctx.today,
    view: {
      balanceCents: world.cashBalanceCents ?? null,
      transactions: touches.slice(0, 40),
      lookup: { categories: world.categories, cards: allCards(world) },
      cashCardId: world.cards.find((card) => card.kind === 'cash')?.id ?? null,
      debitCards: world.cards.filter((card) => card.kind === 'debit'),
    },
  }
}

// Los pagos de tarjetas de crédito que vienen, para Inicio.
export async function listCardPayments(): Promise<CardDebt[]> {
  const { cardDebts } = await loadMemberships()
  return (cardDebts ?? []).filter((debt) => debt.dueOn !== null)
}

// Ahorros y deudas, con su avance.
export async function getSavingsDebts(): Promise<SavingsDebtsView> {
  const { world, ctx } = await loadFinance()
  const savings = world.savings.map((goal) => savingView(goal, world.transactions, ctx.today))
  const debts = world.debts.map(debtView)
  return {
    savings,
    debts,
    savedTotalCents: savings.reduce((sum, goal) => sum + goal.savedCents, 0),
    debtLeftCents: debts.reduce((sum, debt) => sum + debt.leftCents, 0),
  }
}

// Membresías y tarjetas: cada tarjeta con cuántas membresías activas paga y cuánto suman al mes.
export async function getMemberships(): Promise<MembershipsView> {
  const [{ cards: liveCards, memberships: records, charges, cardDebts }, ctx] = await Promise.all([loadMemberships(), getMockContext()])
  const memberships = records
    .map((record) => toMembership(record, liveCards, ctx.today))
    .sort((a, b) => (a.status === b.status ? a.nextChargeOn.localeCompare(b.nextChargeOn) : a.status === 'active' ? -1 : 1))

  const active = records.filter((record) => record.status === 'active')
  const cards: CardView[] = liveCards.map((card) => {
    const mine = active.filter((record) => record.cardId === card.id)
    return { ...card, membershipCount: mine.length, monthlyCents: mine.reduce((sum, record) => sum + monthlyEquivalentCents(record), 0) }
  })

  return {
    cards,
    memberships,
    // `?? []`: si la API desplegada todavía no manda los cobros, la pestaña sigue funcionando.
    charges: charges ?? [],
    cardDebts: cardDebts ?? [],
    monthlyCents: active.reduce((sum, record) => sum + monthlyEquivalentCents(record), 0),
    activeCount: active.length,
  }
}

// Presupuesto de la quincena en curso: el límite de cada categoría contra lo que va gastado.
export async function getBudget(): Promise<BudgetView> {
  const { world, ctx } = await loadFinance()
  const rows = budgetRows(world.categories, transactionsOfPeriod(world.transactions, periodOf(ctx.today)))
  const { spentCents, plannedCents } = budgetTotals(rows)
  return {
    period: periodOf(ctx.today),
    rows,
    spentCents,
    plannedCents,
    progressText: budgetProgressText(spentCents, plannedCents, ctx.today),
    alerts: world.budgetAlerts,
    lookup: { categories: world.categories, cards: allCards(world) },
  }
}
