// How a cell of her backpack looks, wherever cells are shown (the menu's backpack view, the storage chest's two sides): sizes are fractions of the cell's side.

// The frame's corner and line, the count's type and its gap off the cell's foot.
const CELL = { corner: 0.22, line: 0.021, count: 0.177, foot: 0.021 }

/** How far apart cells stand, in cell sides. */
export const CELL_PITCH = 7 / 6

/** The picture's half side in a cell and how far its centre stands over the cell's; a stack's is clear of its count. */
export const cellPhoto = (stacked) => (stacked ? { half: 0.39, up: 0.09 } : { half: 0.46, up: 0 })

/** One cell on canvas `g`, its top-left at (x, y) and `side` px across, with `count` at its foot, or null for none. */
export function paintCell(g, x, y, side, count) {
  g.beginPath()
  g.roundRect(x, y, side, side, CELL.corner * side)
  g.fillStyle = '#173154'
  g.fill()
  g.lineWidth = CELL.line * side
  g.strokeStyle = '#2f5f95'
  g.stroke()
  if (count === null) return
  g.font = `bold ${Math.round(CELL.count * side)}px "Noto Serif", Georgia, "Times New Roman", serif`
  g.textAlign = 'center'
  g.textBaseline = 'bottom'
  g.fillStyle = '#ffe9c0'
  g.fillText(String(count), x + side / 2, y + side * (1 - CELL.foot))
}
