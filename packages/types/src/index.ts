/**
 * @agentcrm/types
 *
 * Shared TypeScript types for API request/response shapes and core domain
 * entities, consumed by both apps/web (frontend API client) and apps/api
 * (controllers) so a contract change is caught at compile time on both
 * sides — see docs/PRODUCT_STRUCTURE.md §3.
 */
export * from './common';
export * from './contacts';
export * from './companies';
export * from './deals';
export * from './activities';
export * from './organizations';
export * from './pipelines';
export * from './ai';
export * from './documents';
export * from './workflows';
export * from './chat';
export * from './agent';
export * from './email';
export * from './notifications';
export * from './leads';
export * from './import-export';
export * from './custom-fields';
export * from './duplicate-detection';
