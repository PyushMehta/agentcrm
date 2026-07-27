import { Module } from '@nestjs/common';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';
import { EmailSyncService } from './email-sync.service';
import { EmailSendService } from './email-send.service';
import { EmailLinkingService } from './email-linking.service';
import { EmailAccountsRepository } from './repositories/email-accounts.repository';
import { EmailMessagesRepository } from './repositories/email-messages.repository';
import { EmailCredentialCipher } from './crypto/email-credential-cipher';
import { SmtpProvider } from './providers/smtp.provider';
import { ImapProvider } from './providers/imap.provider';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';

@Module({
  // One-directional: EmailLinkingService only reads from
  // ContactsService/CompaniesService (never the reverse — the Contact/
  // Company "Email History" widget is served by EmailController itself,
  // as GET /email/contacts/:id/history and /email/companies/:id/history,
  // specifically so ContactsModule/CompaniesModule never need to import
  // EmailModule back). No forwardRef needed, unlike the genuine
  // Contacts<->Companies cycle — see ContactsModule's class comment.
  imports: [ContactsModule, CompaniesModule],
  controllers: [EmailController],
  providers: [
    EmailService,
    EmailSyncService,
    EmailSendService,
    EmailLinkingService,
    EmailAccountsRepository,
    EmailMessagesRepository,
    EmailCredentialCipher,
    SmtpProvider,
    ImapProvider,
  ],
  // Sprint 18: exported so DuplicateDetectionModule can inject
  // EmailService (to reassign EmailMessage.contactId/companyId during a
  // merge) — only the Service, never EmailMessagesRepository, same
  // "one Repository per table" rule as every other cross-module export
  // in this codebase.
  exports: [EmailService],
})
export class EmailModule {}
