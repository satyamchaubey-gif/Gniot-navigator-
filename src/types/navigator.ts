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

export interface CameraAngles {
  theta: number;
  phi: number;
  fov?: number;
}

export interface LocationItem {
  id: string;
  name: string;
  category: LocationCategory;
  description: string;
  coordinates: {
    lat: number;
    lng: number;
  } | null;
  buildingId: string;
  buildingName: string;
  floor: string | null;
  roomNumber: string | null;
  virtualTourAvailable: boolean;
  tourSceneId: string | null;
  tourPanoId: number | null;
  tourNavigationPath: string | null;
  tourCameraAngles?: CameraAngles;
  permittedTourUrl: string;
  verificationStatus: VerificationStatus;
  facilities: string[];
  tags: string[];
  iconType?: string;
}

export type ViewMode = 'map' | 'split' | 'tour';

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  estimatedSeconds: number;
}

export interface CampusRoute {
  from: LocationItem;
  to: LocationItem;
  totalDistanceMeters: number;
  walkingMinutes: number;
  steps: RouteStep[];
  pathCoordinates: [number, number][];
}

export interface FilterState {
  category: string;
  tourOnly: boolean;
  searchQuery: string;
}
