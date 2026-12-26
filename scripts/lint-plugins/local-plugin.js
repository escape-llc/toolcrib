// The repo's own toolcrib-local rules as an oxlint JS plugin (referenced from the
// root .oxlintrc.json). Contributor-only: never vendored.
import { noRawStyleWrites } from '../eslint-rules/local/no-raw-style-writes.js';

export default { meta: { name: 'toolcrib-local' }, rules: { 'no-raw-style-writes': noRawStyleWrites } };
