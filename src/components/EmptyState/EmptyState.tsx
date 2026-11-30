import React, { type ReactNode } from 'react';
import { type StyleFreeAttributes } from '../../theme/safeProps';

/** Props for the root `<EmptyState>` container. */
export interface EmptyStateProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

/** Props for the `<EmptyState.Icon>` slot. */
export interface EmptyStateIconProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

/** Props for the `<EmptyState.Title>` slot. */
export interface EmptyStateTitleProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

/** Props for the `<EmptyState.Description>` slot. */
export interface EmptyStateDescriptionProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

/** Props for the `<EmptyState.Action>` slot. */
export interface EmptyStateActionProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

const EmptyStateRoot: React.FC<EmptyStateProps> = ({ children, ...props }) => {
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: '0.5rem',
        padding: 'var(--ai-padding-lg, 2.5rem 1.5rem)',
      }}
    >
      {children}
    </div>
  );
};

const EmptyStateIcon: React.FC<EmptyStateIconProps> = ({ children, ...props }) => {
  return (
    <div
      {...props}
      style={{
        fontSize: '2.5rem',
        lineHeight: 1,
        color: 'var(--ai-text-secondary, #9ca3af)',
        marginBottom: '0.5rem',
      }}
    >
      {children}
    </div>
  );
};

const EmptyStateTitle: React.FC<EmptyStateTitleProps> = ({ children, ...props }) => {
  return (
    <div
      {...props}
      style={{
        fontWeight: 'var(--ai-font-weight-bold, 700)',
        fontSize: '1rem',
        color: 'var(--ai-text-primary, #111827)',
      }}
    >
      {children}
    </div>
  );
};

const EmptyStateDescription: React.FC<EmptyStateDescriptionProps> = ({ children, ...props }) => {
  return (
    <div
      {...props}
      style={{
        fontSize: '0.875rem',
        color: 'var(--ai-text-secondary, #6b7280)',
        maxWidth: '24rem',
      }}
    >
      {children}
    </div>
  );
};

const EmptyStateAction: React.FC<EmptyStateActionProps> = ({ children, ...props }) => {
  return (
    <div
      {...props}
      style={{
        marginTop: '0.75rem',
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </div>
  );
};

/**
 * @manifest Slot-based placeholder for an empty list/search/error state — same compositional pattern as `<Card>`
 * @manifestConstraints Only `<EmptyState.Title>` is expected — Icon/Description/Action are all optional
 * @manifestCategory Data Display
 */
export const EmptyState: React.FC<EmptyStateProps> & {
  Icon: React.FC<EmptyStateIconProps>;
  Title: React.FC<EmptyStateTitleProps>;
  Description: React.FC<EmptyStateDescriptionProps>;
  Action: React.FC<EmptyStateActionProps>;
} = /* @__PURE__ */ Object.assign(EmptyStateRoot, {
  Icon: /* @__PURE__ */ Object.assign(EmptyStateIcon, { displayName: 'EmptyState.Icon' }),
  Title: /* @__PURE__ */ Object.assign(EmptyStateTitle, { displayName: 'EmptyState.Title' }),
  Description: /* @__PURE__ */ Object.assign(EmptyStateDescription, { displayName: 'EmptyState.Description' }),
  Action: /* @__PURE__ */ Object.assign(EmptyStateAction, { displayName: 'EmptyState.Action' }),
  displayName: 'EmptyState',
});
