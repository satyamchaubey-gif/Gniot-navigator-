import { LocationItem, CampusRoute, RouteStep } from '../types/navigator';

// Haversine formula to calculate distance in meters
export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// Campus Spine Waypoints for Realistic Pedestrian Routing
const WAYPOINTS: { name: string; coord: [number, number] }[] = [
  { name: 'Main Gate Promenade', coord: [28.46142, 77.49415] },
  { name: 'Admin Foyer Avenue', coord: [28.46130, 77.49460] },
  { name: 'Central Quad Plaza', coord: [28.46115, 77.49515] },
  { name: 'Library Crossway', coord: [28.46085, 77.49535] },
  { name: 'Block B Concourse', coord: [28.46075, 77.49490] },
  { name: 'PGDM Boulevard', coord: [28.46175, 77.49575] },
  { name: 'Residential Walkway', coord: [28.46030, 77.49600] },
  { name: 'Cafeteria Patio', coord: [28.46060, 77.49570] }
];

export function generateCampusRoute(from: LocationItem, to: LocationItem): CampusRoute | null {
  if (!from.coordinates || !to.coordinates) return null;

  const startCoord: [number, number] = [from.coordinates.lat, from.coordinates.lng];
  const endCoord: [number, number] = [to.coordinates.lat, to.coordinates.lng];

  // Route path coordinates: Start -> nearest campus waypoint -> intermediate -> destination
  const path: [number, number][] = [startCoord];

  // Find closest waypoint to start and end
  let closestToStart = WAYPOINTS[0];
  let minStartDist = Infinity;
  for (const wp of WAYPOINTS) {
    const d = calculateDistanceMeters(startCoord[0], startCoord[1], wp.coord[0], wp.coord[1]);
    if (d < minStartDist) {
      minStartDist = d;
      closestToStart = wp;
    }
  }

  let closestToEnd = WAYPOINTS[0];
  let minEndDist = Infinity;
  for (const wp of WAYPOINTS) {
    const d = calculateDistanceMeters(endCoord[0], endCoord[1], wp.coord[0], wp.coord[1]);
    if (d < minEndDist) {
      minEndDist = d;
      closestToEnd = wp;
    }
  }

  // Add intermediate central spine waypoint if different
  if (closestToStart.name !== closestToEnd.name) {
    if (minStartDist > 15) {
      path.push(closestToStart.coord);
    }
    // Quad connector
    const quad = WAYPOINTS[2];
    if (closestToStart.name !== quad.name && closestToEnd.name !== quad.name) {
      path.push(quad.coord);
    }
    if (minEndDist > 15) {
      path.push(closestToEnd.coord);
    }
  }

  path.push(endCoord);

  // Calculate total path distance
  let totalDistance = 0;
  for (let i = 0; i < path.length - 1; i++) {
    totalDistance += calculateDistanceMeters(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]);
  }

  // Human walking speed ~75 meters/min (4.5 km/h)
  const walkingMinutes = Math.max(1, Math.round(totalDistance / 70));

  // Generate turn-by-turn guidance steps
  const steps: RouteStep[] = [
    {
      instruction: `Depart from ${from.name} (${from.buildingName})`,
      distanceMeters: Math.round(minStartDist),
      estimatedSeconds: Math.round((minStartDist / 70) * 60)
    }
  ];

  if (closestToStart.name !== closestToEnd.name) {
    steps.push({
      instruction: `Head along the main campus walkway toward ${closestToStart.name}`,
      distanceMeters: Math.round(totalDistance * 0.4),
      estimatedSeconds: Math.round((totalDistance * 0.4 / 70) * 60)
    });
    steps.push({
      instruction: `Continue through Central Quad Plaza toward ${to.buildingName}`,
      distanceMeters: Math.round(totalDistance * 0.35),
      estimatedSeconds: Math.round((totalDistance * 0.35 / 70) * 60)
    });
  }

  steps.push({
    instruction: `Arrive at ${to.name} - ${to.floor ? to.floor : 'Entrance Level'} ${to.roomNumber ? `(${to.roomNumber})` : ''}`,
    distanceMeters: Math.round(minEndDist),
    estimatedSeconds: Math.round((minEndDist / 70) * 60)
  });

  return {
    from,
    to,
    totalDistanceMeters: totalDistance,
    walkingMinutes,
    steps,
    pathCoordinates: path
  };
}
