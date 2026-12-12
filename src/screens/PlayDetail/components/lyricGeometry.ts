export interface LyricFrame {
  y: number
  height: number
}

// Use the FlatList cell's actual coordinates: translated and wrapped verses
// need not have equal heights and off-screen cells may not exist at all.
export const centerOffset = (frame: LyricFrame, viewport: number) =>
  Math.max(0, frame.y + (frame.height - viewport) / 2)

export const lyricAtCenter = (frames: Map<number, LyricFrame>, offset: number, viewport: number, lastIndex: number) => {
  const target = offset + viewport / 2
  // The half-viewport spacers put the center exactly on an outside edge
  // at either scroll limit. Never clamp to the nearest *mounted* cell in
  // the middle of a virtualized list.
  const first = frames.get(0)
  if (first && target <= first.y) return 0
  const last = frames.get(lastIndex)
  if (last && target >= last.y + last.height) return lastIndex
  for (const [index, frame] of frames) {
    if (target >= frame.y && target < frame.y + frame.height) return index
  }
  return -1
}
