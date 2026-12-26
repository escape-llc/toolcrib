// The repo's own toolcrib-internal rules as an oxlint JS plugin (referenced from
// the root .oxlintrc.json). Contributor-only: never vendored.
import { themeTokensPlugin } from '../eslint-rules/theme-tokens.js';

export default { meta: { name: 'toolcrib-internal' }, rules: themeTokensPlugin.rules };
