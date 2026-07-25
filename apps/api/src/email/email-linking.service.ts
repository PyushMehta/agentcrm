import { Injectable } from '@nestjs/common';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';

export interface ResolvedEmailLinks {
  contactId: string | null;
  companyId: string | null;
}

/**
 * Auto-relates a synced or sent EmailMessage to an existing Contact and
 * Company by email address — the brief's "Contact Linking" feature.
 * Read-only lookups against ContactsService/CompaniesService (never the
 * Repository directly, preserving the module-boundary convention every
 * other cross-module dependency in this codebase follows). Never creates
 * a Contact or Company — "never duplicate contacts" per the brief.
 */
@Injectable()
export class EmailLinkingService {
  constructor(
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
  ) {}

  /**
   * `counterpartyAddresses` is whichever side of the message is NOT this
   * CRM's own connected mailbox — the sender for an inbound message, the
   * recipients for an outbound one. Only those addresses are meaningful
   * to match against a Contact; matching the connected mailbox's own
   * address would link every message to whichever Contact happens to
   * share that address, if any.
   */
  async resolveLinks(
    organizationId: string,
    counterpartyAddresses: string[],
  ): Promise<ResolvedEmailLinks> {
    for (const address of counterpartyAddresses) {
      const contactId = await this.contactsService.findIdByEmailAddress(
        organizationId,
        address,
      );
      if (contactId) {
        return {
          contactId,
          companyId: await this.resolveCompanyId(organizationId, address),
        };
      }
    }

    for (const address of counterpartyAddresses) {
      const companyId = await this.resolveCompanyId(organizationId, address);
      if (companyId) {
        return { contactId: null, companyId };
      }
    }

    return { contactId: null, companyId: null };
  }

  private async resolveCompanyId(
    organizationId: string,
    address: string,
  ): Promise<string | null> {
    const domain = address.split('@')[1]?.toLowerCase();
    if (!domain) {
      return null;
    }
    return this.companiesService.findIdByDomain(organizationId, domain);
  }
}
