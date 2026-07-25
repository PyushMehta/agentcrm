// @ts-check
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

/**
 * Shared ESLint baseline for plain TypeScript packages that have no
 * framework of their own (currently: packages/types, packages/ui).
 * apps/web and apps/api intentionally keep their own framework-specific
 * presets (eslint-config-next, Nest's generated config) rather than
 * extending this — this preset only covers what every plain TS package
 * needs in common.
 */
export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  ...tseslint.configs.recommended,
  // Must come last: disables ESLint stylistic rules that would otherwise
  // fight with Prettier's formatting decisions.
  prettierConfig,
);
