import { Body, Controller, Delete, Inject, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common'
import { type CardCreditInput, cardCreditSchema, type CashBalanceInput, cashBalanceSchema, type CardInput, cardSchema, type MembershipChargeInput, membershipChargeSchema, type MembershipInput, type MembershipPayInput, membershipPaySchema, membershipSchema } from '@kairo/shared'
import { CurrentUser } from '../../auth/current-user.decorator.js'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { CardDebtsService } from './card-debts.service.js'
import { CashService } from './cash.service.js'
import { MembershipsService } from './memberships.service.js'

@Controller('finance')
export class MembershipsController {
  // @Inject() explícito: mismo motivo que en tasks.controller.ts.
  constructor(
    @Inject(MembershipsService) private readonly membershipsService: MembershipsService,
    @Inject(CardDebtsService) private readonly cardDebtsService: CardDebtsService,
    @Inject(CashService) private readonly cashService: CashService,
  ) {}

  // "Esto es lo que traigo en efectivo".
  @Put('cash')
  setCash(@CurrentUser() userId: string, @Body(new ZodValidationPipe(cashBalanceSchema)) body: CashBalanceInput) {
    return this.cashService.setBalance(userId, body.balanceCents)
  }

  @Post('memberships')
  create(@CurrentUser() userId: string, @Body(new ZodValidationPipe(membershipSchema)) body: MembershipInput) {
    return this.membershipsService.save(userId, null, body)
  }

  @Patch('memberships/:id')
  update(
    @CurrentUser() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(membershipSchema)) body: MembershipInput,
  ) {
    return this.membershipsService.save(userId, id, body)
  }

  // "Ya la pagué", antes del día de cobro.
  @Post('memberships/:id/pay')
  pay(
    @CurrentUser() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(membershipPaySchema)) body: MembershipPayInput,
  ) {
    return this.membershipsService.payAhead(userId, id, body.dueOn)
  }

  @Patch('membership-charges/:id')
  setChargeStatus(
    @CurrentUser() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(membershipChargeSchema)) body: MembershipChargeInput,
  ) {
    return this.membershipsService.setChargeStatus(userId, id, body.status)
  }

  @Delete('memberships/:id')
  delete(@CurrentUser() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.membershipsService.delete(userId, id)
  }

  @Post('cards')
  createCard(@CurrentUser() userId: string, @Body(new ZodValidationPipe(cardSchema)) body: CardInput) {
    return this.membershipsService.createCard(userId, body)
  }

  // Lo que se debe hoy y el pago mensual de una tarjeta de crédito.
  @Put('cards/:id/credit')
  setCredit(
    @CurrentUser() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(cardCreditSchema)) body: CardCreditInput,
  ) {
    return this.cardDebtsService.setCredit(userId, id, body)
  }

  @Delete('cards/:id')
  deleteCard(@CurrentUser() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.membershipsService.deleteCard(userId, id)
  }
}
