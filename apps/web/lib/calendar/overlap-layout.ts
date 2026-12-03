export interface VisualOverlapItem {
  top: number
  height: number
  startMinutes: number
  endMinutes: number
  columnIndex: number
  columnCount: number
}

function compareTimeItems<T extends VisualOverlapItem>(a: T, b: T): number {
  if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes
  return a.endMinutes - b.endMinutes
}

function assignClusterColumns<T extends VisualOverlapItem>(cluster: T[]): void {
  if (cluster.length === 0) return

  const columnEnds: number[] = []

  // Cluster items are already ordered by compareTimeItems
  cluster.forEach((item) => {
    let columnIndex = columnEnds.findIndex((colEnd) => colEnd <= item.startMinutes)

    if (columnIndex === -1) {
      columnIndex = columnEnds.length
      columnEnds.push(item.endMinutes)
    } else {
      columnEnds[columnIndex] = item.endMinutes
    }

    item.columnIndex = columnIndex
  })

  const columnCount = Math.max(1, columnEnds.length)
  cluster.forEach((item) => {
    item.columnCount = columnCount
  })
}

/**
 * Allocates side-by-side horizontal columns for calendar time-grid items using
 * **true time overlap** (`endMinutes > nextStartMinutes`). Sequential back-to-back
 * blocks stay 100% full width (`columnCount: 1`), while genuinely concurrent
 * intervals split cleanly into greedily reused side-by-side columns.
 */
export function layoutVisualOverlaps<T extends VisualOverlapItem>(items: T[]): T[] {
  if (items.length === 0) return items
  if (items.length === 1) {
    const first = items[0]
    if (first) {
      first.columnIndex = 0
      first.columnCount = 1
    }
    return items
  }

  const sorted = [...items].sort(compareTimeItems)

  let cluster: T[] = []
  let clusterEnd = -Infinity

  sorted.forEach((item) => {
    if (cluster.length === 0) {
      cluster = [item]
      clusterEnd = item.endMinutes
      return
    }

    if (item.startMinutes < clusterEnd) {
      cluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.endMinutes)
      return
    }

    assignClusterColumns(cluster)
    cluster = [item]
    clusterEnd = item.endMinutes
  })

  assignClusterColumns(cluster)

  return items
}
