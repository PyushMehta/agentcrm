/**
 * Sprint 4 addition — the shape returned by GET /organizations/members,
 * consumed by the Activities module's "filter by User" and "@-mention a
 * teammate" pickers on the frontend. See
 * apps/api/src/organizations/organizations.controller.ts for why this
 * endpoint exists at all (it didn't before Sprint 4).
 */
export interface OrganizationMember {
  id: string;
  name: string;
  email: string;
}
