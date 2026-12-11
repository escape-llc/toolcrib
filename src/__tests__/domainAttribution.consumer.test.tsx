/**
 * #1271 (2b), step 2 ruling 4: a consumer's `data-ai-domain` passes through where the toolkit computes no
 * domain, and the computed domain wins where it computes one. Source: contributing/components.md,
 * "Consumer `data-*` attributes" (consumer attributes spread first, computed ones after; the toolkit wins
 * a collision), and the C1/C2 table of the issue's "2b contract, narrowed".
 *
 * Pitfall guarded: a computed attribute that is `undefined` must not erase the consumer's value, so each
 * "none" row is checked on a component that sets the attribute from a computed value that can be undefined.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Alert } from '../components/Alert/Alert';
import { Badge } from '../components/Badge/Badge';
import { Block } from '../components/Layout/Block';
import { Modal } from '../components/Overlay/Modal';
import { settleOverlay } from './testUtils/overlay';
import { BACKGROUND_TOKEN } from './testUtils/domainCss';
import { DOMAIN_ATTR, outermost, paintersIn } from './testUtils/domainAttribution';

const CONSUMER = 'consumer-domain';

// The attribute is not on the components' typed props (hyphenated JSX attributes are not type-checked).
const consumerAttr = { [DOMAIN_ATTR]: CONSUMER } as Record<string, string>;

describe('consumer data-ai-domain: computed wins, consumer passes through where none is computed', () => {
  describe('soft + subtheme (C1)', () => {
    it('Badge: the computed <s>-bg wins over the consumer value', () => {
      const subtheme = 'error';
      const { container } = render(<Badge subtheme={subtheme} {...consumerAttr}>Label</Badge>);
      const [painter] = outermost(paintersIn(container, BACKGROUND_TOKEN[`${subtheme}-bg`]));
      expect(painter.getAttribute(DOMAIN_ATTR)).toBe(`${subtheme}-bg`);
    });

    it('Alert: the computed <s>-bg wins over the consumer value', () => {
      const subtheme = 'warning';
      const { container } = render(<Alert subtheme={subtheme} {...consumerAttr}>Message</Alert>);
      const [painter] = outermost(paintersIn(container, BACKGROUND_TOKEN[`${subtheme}-bg`]));
      expect(painter.getAttribute(DOMAIN_ATTR)).toBe(`${subtheme}-bg`);
    });

    it('Block: the computed <s>-bg wins over the consumer value', () => {
      const subtheme = 'info';
      const { container } = render(<Block subtheme={subtheme} {...consumerAttr}>Content</Block>);
      const [painter] = outermost(paintersIn(container, BACKGROUND_TOKEN[`${subtheme}-bg`]));
      expect(painter.getAttribute(DOMAIN_ATTR)).toBe(`${subtheme}-bg`);
    });
  });

  describe('no computed domain (C1 "none" rows)', () => {
    it('Badge with no subtheme or variant: the consumer value passes through', () => {
      const { container } = render(<Badge {...consumerAttr}>Label</Badge>);
      expect(container.querySelector(`[${DOMAIN_ATTR}]`)?.getAttribute(DOMAIN_ATTR)).toBe(CONSUMER);
    });

    it('Badge solid + subtheme: the consumer value passes through', () => {
      const { container } = render(<Badge subtheme="success" appearance="solid" {...consumerAttr}>Label</Badge>);
      expect(container.querySelector(`[${DOMAIN_ATTR}]`)?.getAttribute(DOMAIN_ATTR)).toBe(CONSUMER);
    });

    it('Alert outline + subtheme: the consumer value passes through', () => {
      const { container } = render(<Alert subtheme="error" appearance="outline" {...consumerAttr}>Message</Alert>);
      expect(container.querySelector(`[${DOMAIN_ATTR}]`)?.getAttribute(DOMAIN_ATTR)).toBe(CONSUMER);
    });

    it('Block with no subtheme: the consumer value passes through', () => {
      const { container } = render(<Block {...consumerAttr}>Content</Block>);
      expect(container.querySelector(`[${DOMAIN_ATTR}]`)?.getAttribute(DOMAIN_ATTR)).toBe(CONSUMER);
    });
  });

  describe('overlay (C2)', () => {
    it('Modal: the computed "surface" wins over the consumer value on the popup', async () => {
      render(<Modal trigger={<button>Open</button>} {...consumerAttr}><Modal.Body>Modal content</Modal.Body></Modal>);
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
      const [painter] = outermost(paintersIn(document.body, BACKGROUND_TOKEN.surface));
      expect(painter.getAttribute(DOMAIN_ATTR)).toBe('surface');
    });
  });
});
