import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationDeliveryService } from './notification-delivery.service';
import { NotificationsRepository } from './repositories/notifications.repository';

/**
 * No imports of any other feature module — `NotificationDeliveryService`
 * reacts to events over the already-global `EventEmitter2` bus
 * (`EventEmitterModule.forRoot()` in AppModule) rather than depending on
 * DealsModule/ContactsModule/CompaniesModule/WorkflowsModule/AiSummaryModule/
 * AiSalesModule/RagModule/ChatModule/AgentModule/EmailModule directly —
 * the entire point of building Notifications on the event bus instead of
 * direct service injection (see NotificationDeliveryService's class
 * comment). Each of those 10 modules gets ONE new outbound line (an
 * `eventEmitter.emitAsync(...)` call) rather than a new dependency on
 * this module.
 */
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationDeliveryService,
    NotificationsRepository,
  ],
})
export class NotificationsModule {}
