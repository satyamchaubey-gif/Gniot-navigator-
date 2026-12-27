export type LocationCategory =
  | 'Campus Grounds'
  | 'Entrances & Gates'
  | 'Academic & Classrooms'
  | 'Specialized Labs'
  | 'Libraries & Study'
  | 'Administration'
  | 'Auditoriums & Halls'
  | 'Student Life & Hostels'
  | 'Transit & Connectivity';

export type VerificationStatus = 'verified' | 'campus_level' | 'unverified';
export type LatLng = [number, number];

export interface LocationItem {
  id: string;
  name: string;
  category: LocationCategory;
  description: string;
  coordinates: { lat: number; lng: number } | null;
  buildingId: string;
  buildingName: string;
  floor: string | null;
  roomNumber: string | null;
  verificationStatus: VerificationStatus;
  facilities: string[];
  tags: string[];
}

export type Turn = 'start' | 'straight' | 'left' | 'right' | 'back' | 'arrive';

export interface RouteStep {
  turn: Turn;
  instruction: string;
  distanceMeters: number;
  /** Distance from the start of the route to where this step begins. */
  startsAt: number;
}

export interface CampusRoute {
  totalDistanceMeters: number;
  walkingMinutes: number;
  steps: RouteStep[];
  path: LatLng[];
}
