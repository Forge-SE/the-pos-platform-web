interface Span {
  left: number
  width: number
}

/** Browsers round scroll positions, so allow a small difference. */
const TOLERANCE = 4

export function isStageVisible(stage: Span, view: Span) {
  return (
    stage.left >= view.left - TOLERANCE &&
    stage.left + stage.width <= view.left + view.width + TOLERANCE
  )
}

/**
 * Which stage tab to highlight as the board scrolls. A tablet shows two
 * stages at once, so the current one stays highlighted while it is fully on
 * screen; otherwise the stage nearest the left edge is.
 */
export function highlightedStage(stages: Span[], view: Span, current: number) {
  if (isStageVisible(stages[current], view)) return current
  const distance = (index: number) => Math.abs(stages[index].left - view.left)
  return stages.reduce(
    (best, _stage, index) => (distance(index) < distance(best) ? index : best),
    0
  )
}
