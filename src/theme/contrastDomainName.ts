import { type SubthemeName } from './subtheme';

/** A surface level: the page plus up to three containers. */
export type Level = 1 | 2 | 3;

/** The fills a contrast domain can start (a solid palette role). */
export type Fill = 'primary' | 'secondary' | 'accent' | 'quaternary';

/**
 * Every value `data-ai-domain` may take (#1307): a closed union, so a name nobody has a rule for does not compile.
 * `src/theme/contrastDomains.ts` keeps one rule per name; a test pins the two as equal.
 */
export type ContrastDomainName =
  | 'page'
  | 'surface'
  | 'surface-container'
  | `surface-${0 | Level}`
  | `${SubthemeName}-bg`
  | Fill
  | SubthemeName;
