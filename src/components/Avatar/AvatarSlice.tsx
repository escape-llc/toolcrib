import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    avatar: Partial<AvatarSliceState>;
  }
}

/** @barrelExport */
export type AvatarRadius = Size5 | SizeNone;

export interface AvatarSliceState {
  /** Corner radius step; ignored while `round` is true. */
  radius: AvatarRadius;
  /** Fully round avatar; the ladder is ignored while true. */
  round: boolean;
}

export interface AvatarCSSVariables extends Record<string, string> {
  '--ai-avatar-radius': string;
}

export const defaultAvatarState: AvatarSliceState = {
  radius: 'md',
  round: true,
};

/** The one fully-round radius; a percentage, so it is not on the rem ladder. */
const ROUND_RADIUS = '50%';

export function getAvatarVariables(state: AvatarSliceState = defaultAvatarState): AvatarCSSVariables {
  const round = typeof state.round === 'boolean' ? state.round : defaultAvatarState.round;
  const radius = round
    ? ROUND_RADIUS
    : resolveSize('radius', fieldStep(state.radius, SIZE5_STEPS, defaultAvatarState.radius, { none: true }), 1);
  return { '--ai-avatar-radius': radius };
}

export const AvatarThemeSlice: ThemeSlice<AvatarSliceState, AvatarCSSVariables> = {
  id: 'avatar',
  name: '🖼️ Avatar Radius',
  category: 'Data Display',
  defaultState: defaultAvatarState,
  getCSSVariables: getAvatarVariables,
  fieldVars: {
    radius: ['--ai-avatar-radius'],
    round: ['--ai-avatar-radius'],
  },
};
