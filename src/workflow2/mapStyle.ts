/**
 * Visual tokens lifted from ACOS_Process_Map_v10.pptx.
 * Hex values are read straight from the slide XML, so the demo and the deck
 * stay in step. Use the CSS variables (var(--acos-*)) wherever the value must
 * follow dark mode; use these constants for SVG strokes and inline fills.
 */
/** Accents used in SVG, where a style property is needed rather than a class. */
export const PURPLE = 'var(--acos-purple)'
export const PINK = 'var(--acos-pink)'

/**
 * Owner marker colours. The slide's values in light mode; night mode lifts
 * them so they stay legible on the dark ground (see index.css) — the slide's
 * black People marker would otherwise vanish.
 */
export const ACTOR_COLOR = {
  Orchestration: 'var(--actor-orchestration)',
  Measurement: 'var(--actor-measurement)',
  GCOS: 'var(--actor-gcos)',
  People: 'var(--actor-people)',
  Syndigo: 'var(--actor-syndigo)',
  Unilever: 'var(--actor-unilever)',
} as const

/** Legend wording from the slide, used by the legend panel and tooltips. */
export const ACTOR_LABEL = {
  Orchestration: 'Orchestration (ACOS)',
  Measurement: 'Measurement (Stackline)',
  GCOS: 'GCOS — image production',
  People: 'People — human review',
  Syndigo: 'Syndigo — syndication',
  Unilever: 'Unilever systems & feeds',
} as const

/** Square-cornered surface with the slide's thin rule. */
export const panel = 'border bg-[var(--acos-bg)] border-[var(--acos-line)]'
/** Dashed purple frame used for Part 0 intake and the approval gate. */
export const dashedFrame = 'border border-dashed border-[var(--acos-purple)]'
