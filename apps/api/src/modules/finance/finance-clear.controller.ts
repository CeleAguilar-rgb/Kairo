import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common'
import { clearFinanceSchema } from '@kairo/shared'
import { z } from 'zod'
import { CurrentUser } from '../../auth/current-user.decorator.js'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { FinanceClearRepository } from './finance-clear.repository.js'

@Controller('finance')
export class FinanceClearController {
  // @Inject() explícito: mismo motivo que en tasks.controller.ts.
  constructor(@Inject(FinanceClearRepository) private readonly financeClearRepository: FinanceClearRepository) {}

  // "Limpiar finanzas": los movimientos de UNA quincena a la papelera. El cuerpo exige `confirm: true` y la
  // quincena (`AAAA-MM-1` o `-2`) para que una llamada vacía no borre nada.
  @Post('clear')
  @HttpCode(200)
  clear(@CurrentUser() userId: string, @Body(new ZodValidationPipe(clearFinanceSchema)) body: z.infer<typeof clearFinanceSchema>) {
    return this.financeClearRepository.clearPeriod(userId, body.period)
  }
}
