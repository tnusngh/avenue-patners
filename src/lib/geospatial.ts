/**
 * Geospatial utilities for working with PostGIS geometry data
 */

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface BoundingBox {
  north: number;
  south: number;
  east: number;
  west: number;
}

/**
 * Convert latitude and longitude to PostGIS POINT geometry
 * @param latitude - Latitude coordinate
 * @param longitude - Longitude coordinate
 * @returns PostGIS POINT geometry string
 */
export function createPointGeometry(latitude: number, longitude: number): string {
  return `POINT(${longitude} ${latitude})`;
}

/**
 * Extract latitude and longitude from PostGIS POINT geometry
 * @param geometry - PostGIS POINT geometry string
 * @returns Object with latitude and longitude
 */
export function extractLatLngFromGeometry(geometry: string | null): LatLng | null {
  if (!geometry) return null;

  // Parse POINT(lng lat) format
  const match = geometry.match(/POINT\(([^)]+)\)/);
  if (!match) return null;

  const [longitude, latitude] = match[1].split(" ").map(Number);
  return { latitude, longitude };
}

/**
 * Create a bounding box for radius-based searches
 * @param centerLat - Center latitude
 * @param centerLng - Center longitude
 * @param radiusKm - Radius in kilometers
 * @returns Bounding box coordinates
 */
export function createBoundingBox(
  centerLat: number,
  centerLng: number,
  radiusKm: number,
): BoundingBox {
  const earthRadius = 6371; // Earth's radius in kilometers
  const latDelta = (radiusKm / earthRadius) * (180 / Math.PI);
  const lngDelta =
    ((radiusKm / earthRadius) * (180 / Math.PI)) / Math.cos((centerLat * Math.PI) / 180);

  return {
    north: centerLat + latDelta,
    south: centerLat - latDelta,
    east: centerLng + lngDelta,
    west: centerLng - lngDelta,
  };
}

/**
 * Calculate distance between two points using Haversine formula
 * @param point1 - First point
 * @param point2 - Second point
 * @returns Distance in kilometers
 */
export function calculateDistance(point1: LatLng, point2: LatLng): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((point2.latitude - point1.latitude) * Math.PI) / 180;
  const dLng = ((point2.longitude - point1.longitude) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((point1.latitude * Math.PI) / 180) *
      Math.cos((point2.latitude * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Validate latitude and longitude coordinates
 * @param latitude - Latitude to validate
 * @param longitude - Longitude to validate
 * @returns True if coordinates are valid
 */
export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    !isNaN(latitude) &&
    !isNaN(longitude)
  );
}
