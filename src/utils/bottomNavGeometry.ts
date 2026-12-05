export interface BottomNavNotchParams {
  width: number;
  height: number;
  centerX: number | null;
}

/**
 * Generates an SVG path for a pill-shaped bottom navigation bar with a smooth
 * concave circular cradle cutout centered at `centerX` (or a clean rounded
 * pill when `centerX` is null).
 */
export function buildBottomNavNotchPath({
  width,
  height,
  centerX,
}: BottomNavNotchParams): string {
  const safeW = Math.max(120, Math.round(width * 10) / 10);
  const safeH = Math.max(48, Math.round(height * 10) / 10);
  const bottomR = Math.min(26, safeH / 2);
  const defaultTopR = Math.min(22, safeH / 2);

  if (centerX === null || !Number.isFinite(centerX)) {
    return [
      `M 0 ${defaultTopR}`,
      `Q 0 0 ${defaultTopR} 0`,
      `L ${safeW - defaultTopR} 0`,
      `Q ${safeW} 0 ${safeW} ${defaultTopR}`,
      `L ${safeW} ${safeH - bottomR}`,
      `Q ${safeW} ${safeH} ${safeW - bottomR} ${safeH}`,
      `L ${bottomR} ${safeH}`,
      `Q 0 ${safeH} 0 ${safeH - bottomR}`,
      'Z',
    ].join(' ');
  }

  const notchHalf = 30;
  const notchDepth = 27;
  const clampedCenter = Math.max(notchHalf + 8, Math.min(safeW - notchHalf - 8, centerX));
  const x0 = Math.round((clampedCenter - notchHalf) * 10) / 10;
  const x2 = Math.round((clampedCenter + notchHalf) * 10) / 10;
  const cx = Math.round(clampedCenter * 10) / 10;

  const leftTopR = Math.round(Math.min(defaultTopR, Math.max(10, x0)) * 10) / 10;
  const rightTopR = Math.round(Math.min(defaultTopR, Math.max(10, safeW - x2)) * 10) / 10;

  // Smooth cubic S-curves forming the concave cradle around the floating orb
  const leftCp1X = Math.round((x0 + 11.5) * 10) / 10;
  const leftCp2X = Math.round((cx - 21) * 10) / 10;
  const rightCp1X = Math.round((cx + 21) * 10) / 10;
  const rightCp2X = Math.round((x2 - 11.5) * 10) / 10;

  return [
    `M 0 ${leftTopR}`,
    `Q 0 0 ${leftTopR} 0`,
    `L ${x0} 0`,
    `C ${leftCp1X} 0 ${leftCp2X} ${notchDepth} ${cx} ${notchDepth}`,
    `C ${rightCp1X} ${notchDepth} ${rightCp2X} 0 ${x2} 0`,
    `L ${safeW - rightTopR} 0`,
    `Q ${safeW} 0 ${safeW} ${rightTopR}`,
    `L ${safeW} ${safeH - bottomR}`,
    `Q ${safeW} ${safeH} ${safeW - bottomR} ${safeH}`,
    `L ${bottomR} ${safeH}`,
    `Q 0 ${safeH} 0 ${safeH - bottomR}`,
    'Z',
  ].join(' ');
}

export function getBottomNavTabCenterX(
  width: number,
  paddingX: number,
  tabCount: number,
  activeIndex: number
): number | null {
  if (activeIndex < 0 || activeIndex >= tabCount || tabCount <= 0 || width <= paddingX * 2) {
    return null;
  }
  const innerWidth = width - paddingX * 2;
  const colWidth = innerWidth / tabCount;
  return paddingX + (activeIndex + 0.5) * colWidth;
}
