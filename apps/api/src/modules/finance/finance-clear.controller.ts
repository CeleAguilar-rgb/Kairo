import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common'
import { clearFinanceSchema } from '@kairo/shared'
import { z } from 'zod'
import { AccountService } from '../../account/account.service.js'
import { CurrentUser } from '../../auth/current-user.decorator.js'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { FinanceClearRepository } from './finance-clear.repository.js'
import { todayIn } from './finance-utils.js'

@Controller('finance')
export class FinanceClearController {
  // @Inject() explícito: mismo motivo que en tasks.controller.ts.
  constructor(
    @Inject(FinanceClearRepository) private readonly financeClearRepository: FinanceClearRepository,
    @Inject(AccountService) private readonly accountService: AccountService,
  ) {}

  // "Limpiar finanzas": los movimientos de UNA quincena a la papelera. El cuerpo exige `confirm: true` y la
  // quincena (`AAAA-MM-1` o `-2`) para que una llamada vacía no borre nada.
  @Post('clear')
  @HttpCode(200)
  async clear(@CurrentUser() userId: string, @Body(new ZodValidationPipe(clearFinanceSchema)) body: z.infer<typeof clearFinanceSchema>) {
    const { profile } = await this.accountService.getMe(userId)
    return this.financeClearRepository.clearPeriod(userId, body.period, todayIn(profile.timezone), body.parts)
  }
}
