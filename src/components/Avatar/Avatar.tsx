'use client';

import React, { type ReactNode } from 'react';
import { Avatar as BaseAvatar } from '@base-ui/react/avatar';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { avatarGrouped, type AvatarSlicePatch } from './AvatarSlice';

/** Props for the `<Avatar>` user/entity image with fallback. */
export interface AvatarProps extends DataAttributes {
  /** Image URL. Falls back to `fallback` if omitted, loading, or failing to load. */
  src?: string;
  /** Accessible alt text for the image. */
  alt?: string;
  /** Content shown while `src` is missing/loading/erroring — typically initials. */
  fallback: ReactNode;
  /** Diameter. @default 'md' */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Delay in milliseconds before the fallback renders while the image is
   * still loading, avoiding a flash of fallback content for a fast-loading
   * image. Omitted by default — the fallback renders immediately with no
   * artificial delay unless one is passed, so defaulting this to a
   * nonzero value here would force every avatar
   * with no `src` — the common initials-only case — to sit blank for that
   * long before showing its fallback, for no benefit.
   */
  fallbackDelayMs?: number;
  /** Per-instance override for the avatar's corner (`corner`: round, or rounded with a radius step). */
  overrides?: AvatarSlicePatch;
}

const SIZE_DIAMETER: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: '1.75rem',
  md: '2.5rem',
  lg: '3.5rem',
};

const SIZE_FONT: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: '0.6875rem',
  md: '0.875rem',
  lg: '1.125rem',
};

/**
 * @manifest User/entity avatar image with automatic initials fallback
 * @manifestCategory Data Display
 */
export const Avatar: React.FC<AvatarProps> = ({
  src,
  alt = '',
  fallback,
  size = 'md',
  fallbackDelayMs,
  overrides,
  ...rest
}) => {
  const { vars: avatarVars, groups } = useInstanceScopedOverrides(avatarGrouped, overrides);
  return (
  <BaseAvatar.Root
    {...pickDataAttributes(rest)}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: SIZE_DIAMETER[size],
      height: SIZE_DIAMETER[size],
      ...cornerRadius('var(--ai-avatar-radius, 50%)'),
      overflow: 'hidden',
      background: 'var(--ai-color-surface-container)',
      flexShrink: 0,
      userSelect: 'none',
      ...avatarVars,
    }}
  >
    <BaseAvatar.Image
      src={src}
      alt={alt}
      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
    />
    <BaseAvatar.Fallback
      delay={fallbackDelayMs}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        fontSize: SIZE_FONT[size],
        fontWeight: 'var(--ai-font-weight-bold, 700)',
        color: 'var(--ai-color-text-muted)',
        background: 'var(--ai-color-surface-container)',
      }}
    >
      <InstanceOverrideScope sliceId={avatarGrouped.id} groups={groups}>
        {fallback}
      </InstanceOverrideScope>
    </BaseAvatar.Fallback>
  </BaseAvatar.Root>
  );
};
