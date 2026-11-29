/** Демо-QR без внешних библиотек: детерминированный рисунок из одноразового кода (сеть не нужна). */
export function QrPattern({ token, size = 21 }: { token: string; size?: number }) {
  let seed = 0;
  for (const char of token) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const cells: boolean[] = [];
  for (let index = 0; index < size * size; index += 1) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    cells.push(((seed >>> 16) & 1) === 1);
  }
  const finder = (x: number, y: number) =>
    [[0, 0], [size - 7, 0], [0, size - 7]].some(([fx, fy]) => {
      const dx = x - fx!;
      const dy = y - fy!;
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
      return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
    });
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={180} height={180} role="img" aria-label="QR для погашения" data-testid="voucher-qr">
      <rect width={size} height={size} fill="var(--color-bg)" />
      {cells.map((on, index) => {
        const x = index % size;
        const y = Math.floor(index / size);
        const inFinderZone = [[0, 0], [size - 7, 0], [0, size - 7]].some(([fx, fy]) => x >= fx! - 1 && x <= fx! + 7 && y >= fy! - 1 && y <= fy! + 7);
        const filled = inFinderZone ? finder(x, y) : on;
        return filled ? <rect key={index} x={x} y={y} width={1} height={1} fill="var(--color-text)" /> : null;
      })}
    </svg>
  );
}
