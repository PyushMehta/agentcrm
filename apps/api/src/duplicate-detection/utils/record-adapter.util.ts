import type { Company, Contact, Deal, MergeEntityType } from '@agentcrm/types';
import type { RuleMatchableRecord } from './rule-based-matcher.util';

type MergeableRecord = Contact | Company | Deal;

/** Adapts whichever of Contact/Company/Deal into the flat shape both
 * the rule-based matcher and the AI prompt-variable builder need — the
 * one place that knows "a Contact's name is firstName+lastName, a
 * Company's/Deal's name is just `name`" so neither `scoreWithRules`
 * nor `buildAiVariables` has to branch on entityType themselves. */
export function toRuleMatchable(
  entityType: MergeEntityType,
  record: MergeableRecord,
): RuleMatchableRecord {
  if (entityType === 'CONTACT') {
    const contact = record as Contact;
    return {
      name: `${contact.firstName} ${contact.lastName}`,
      email: contact.email,
      phone: contact.phone,
      companyName: contact.company?.name ?? null,
    };
  }
  if (entityType === 'COMPANY') {
    const company = record as Company;
    return {
      name: company.name,
      email: company.email,
      phone: company.phone,
      companyName: null,
    };
  }
  const deal = record as Deal;
  return {
    name: deal.name,
    email: null,
    phone: null,
    companyName: deal.company?.name ?? null,
  };
}

/** Builds the `{{recordAName}}`/etc. variables the `duplicate-scorer`
 * prompt template needs — deliberately never includes anything beyond
 * what's already visible elsewhere in the CRM (no raw customFields
 * dump beyond stringifying the object; see the brief's own "include
 * custom field values in the context"). */
export function buildAiVariables(
  entityType: MergeEntityType,
  record: MergeableRecord,
): {
  name: string;
  email: string;
  phone: string;
  company: string;
  customFields: string;
  created: string;
} {
  const matchable = toRuleMatchable(entityType, record);
  return {
    name: matchable.name,
    email: matchable.email ?? 'none on file',
    phone: matchable.phone ?? 'none on file',
    company: matchable.companyName ?? 'none on file',
    customFields: formatCustomFields(record.customFields),
    created: record.createdAt,
  };
}

function formatCustomFields(
  customFields: Record<string, unknown> | null,
): string {
  if (!customFields || Object.keys(customFields).length === 0) {
    return 'none';
  }
  return Object.entries(customFields)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(', ');
}
