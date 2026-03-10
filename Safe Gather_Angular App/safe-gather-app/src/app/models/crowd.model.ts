export interface Zone {
    id: string;
    name: string;
    area: number; // in m²
    density: number; // people per m²
    peopleCount: number;
    riskLevel: 'SAFE' | 'MODERATE' | 'RISK' | 'DANGER';
    avgSpeed: number; // m/s
    bottleneck: boolean;
    position: { x: number; y: number };
    videoUrl: string;
  }
  
  export interface Camera {
    id: string;
    name: string;
    location: string;
    status: 'online' | 'offline';
    ipAddress: string;
    currentPeople: number;
    zoneId: string;
    videoUrl: string;
  }
  
  export interface Alert {
    id: string;
    timestamp: Date;
    location: string;
    zone: string;
    riskLevel: 'HIGH' | 'CRITICAL';
    peopleCount: number;
    density: number;
    message: string;
    acknowledged: boolean;
  }
  
  export interface CrowdLog {
    timestamp: number;
    zoneId: string;
    density: number;
    speed: number;
    peopleCount: number;
  }
  
  export interface RiskScore {
    overall: number;
    density: number;
    speedVariation: number;
    directionEntropy: number;
  }
  
  export interface ChartData {
    time: string;
    density: number;
    people: number;
    speed: number;
  }
  