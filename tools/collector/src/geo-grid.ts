export interface GridPoint {
  index: number;
  row: number;
  col: number;
  label: string;
  lat: number;
  lng: number;
}

const ROW_LABELS = ['Far North', 'North', 'Central', 'South', 'Far South'] as const;
const COL_LABELS = ['Far West', 'West', 'Center', 'East', 'Far East'] as const;

/**
 * Generates a 5x5 WGS84 coordinate grid centered on (centerLat, centerLng).
 * Default spacing is 1.5 miles between adjacent intersections (~6x6 mi coverage).
 */
export function build5x5Grid(
  centerLat: number,
  centerLng: number,
  spacingMiles = 1.5
): GridPoint[] {
  const latDegPerMile = 1 / 69.0;
  const lngDegPerMile = 1 / (69.172 * Math.cos((centerLat * Math.PI) / 180));

  const points: GridPoint[] = [];
  let index = 0;
  for (let row = 0; row < 5; row++) {
    const northOffsetMiles = (2 - row) * spacingMiles;
    for (let col = 0; col < 5; col++) {
      const eastOffsetMiles = (col - 2) * spacingMiles;
      const lat = Number((centerLat + northOffsetMiles * latDegPerMile).toFixed(6));
      const lng = Number((centerLng + eastOffsetMiles * lngDegPerMile).toFixed(6));
      const label =
        row === 2 && col === 2
          ? 'HQ Center'
          : `${ROW_LABELS[row]} / ${COL_LABELS[col]}`;
      points.push({ index, row, col, label, lat, lng });
      index++;
    }
  }
  return points;
}
