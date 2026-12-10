import { Module } from '@nestjs/common'
import { StorageModule } from '../common/storage/storage.module.js'
import { AccountController } from './account.controller.js'
import { AccountRepository } from './account.repository.js'
import { AccountService } from './account.service.js'
import { AvatarService } from './avatar.service.js'

@Module({
  imports: [StorageModule],
  controllers: [AccountController],
  providers: [AccountService, AccountRepository, AvatarService],
  // Recordatorios necesita getMe() para la zona horaria del perfil (modules.md:
  // un módulo pide datos al service de otro, nunca lee su tabla).
  exports: [AccountService],
})
export class AccountModule {}
