const PALETTE = [0xff5c5c, 0xffb000, 0x7c8cff, 0x00d5c0, 0xc6ff3d, 0xff7ad9, 0x4db8ff, 0xff8a3d, 0xb98cff, 0xf4f4f8]

export function machineColor(name) {
  let value = 0
  for (const char of name) value = (value * 31 + char.charCodeAt(0)) >>> 0
  return PALETTE[value % PALETTE.length]
}

export function originChip(name) {
  const chip = document.createElement('span')
  chip.className = 'origin-chip'
  chip.textContent = name
  chip.style.background = `#${machineColor(name).toString(16).padStart(6, '0')}`
  return chip
}
