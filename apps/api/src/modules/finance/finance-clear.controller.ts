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

  // "Limpiar finanzas": todo a la papelera. El cuerpo exige `confirm: true` para que una llamada vacía no borre nada.
  // El cuerpo solo se valida (`confirm: true`); no se lee.
  @Post('clear')
  @HttpCode(200)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  clear(@CurrentUser() userId: string, @Body(new ZodValidationPipe(clearFinanceSchema)) _body: z.infer<typeof clearFinanceSchema>) {
    return this.financeClearRepository.clearAll(userId)
  }
}
