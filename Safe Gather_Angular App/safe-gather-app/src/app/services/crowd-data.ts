import { DestroyRef, inject, Injectable, signal, PLATFORM_ID } from '@angular/core';
import { BehaviorSubject, Observable, interval } from 'rxjs';
import { Zone, Camera, Alert, CrowdLog } from '../models/crowd.model';
import { HttpClient } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, delay } from 'rxjs/operators';
// import { ChangeDetectorRef } from '@angular/core';
import { error } from 'console';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
// import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root'
})
export class CrowdDataService {
  private zonesSubject = new BehaviorSubject<Zone[]>([]);
  private camerasSubject = new BehaviorSubject<Camera[]>([]);
  private alertsSubject = new BehaviorSubject<Alert[]>([]);
  private historicalDataSubject = new BehaviorSubject<CrowdLog[]>([]);
  
  public zones$ = this.zonesSubject.asObservable();
  public cameras$ = this.camerasSubject.asObservable();
  public alerts$ = this.alertsSubject.asObservable();
  public historicalData$ = this.historicalDataSubject.asObservable();

  private destroyRef = inject(DestroyRef); 
  activeCamera = signal<Camera | null>(null);
  // private platformId = inject(PLATFORM_ID); 

  //Placeholder data to be implemented dynamically in the future
  private readonly ZONE_METADATA = [
    { id: 'A1', name: 'Main Entrance', area: 150, x: 20, y: 20 },
    { id: 'A2', name: 'Gate 3', area: 120, x: 70, y: 15 },
    { id: 'B1', name: 'Food Court', area: 200, x: 45, y: 50 },
    { id: 'B2', name: 'Exit 1', area: 100, x: 15, y: 75 },
    { id: 'C1', name: 'Stadium Entry', area: 180, x: 75, y: 70 },
    { id: 'C2', name: 'Parking Area', area: 250, x: 50, y: 30 },
  ];

  constructor(private http: HttpClient) {
    this.initializeData();
    this.startRealTimeUpdates();
    this.fetchLiveAnalysis();
  }

  public fetchLiveAnalysis(): void {
    const regions = ['Main Entrance', 'Gate 3', 'Food Court', 'Exit 1', 'Stadium Entry', 'Parking Area'];
    const videos = [
      { id: 'Kumbh_video1', url: 'https://safegatherhub1164656247.blob.core.windows.net/kumbh/Kumbh_video1.mp4' },
      { id: 'Kumbh_video2', url: 'https://safegatherhub1164656247.blob.core.windows.net/kumbh/Kumbh_video2.mp4' },
      { id: 'Kumbh_video3', url: 'https://safegatherhub1164656247.blob.core.windows.net/kumbh/Kumbh_video3.mp4' },
      { id: 'Kumbh_video4', url: 'https://safegatherhub1164656247.blob.core.windows.net/kumbh/Kumbh_video4.mp4' }
      // ... add all 6 videos here
    ];

     // Map each video to a "Check then Analyze" flow
    const checkThenAnalyzeRequests = videos.map(video => {
      const resultsUrl = `https://video-analysis-czhjaagmbjdba2a8.southeastasia-01.azurewebsites.net/api/results/${video.id}`;
      const analyzeUrl = `https://video-analysis-czhjaagmbjdba2a8.southeastasia-01.azurewebsites.net/api/analyze`;

      // 1. Try to GET results first
      return this.http.get<any>(resultsUrl).pipe(
        catchError(err => {
          // 2. If results not found (404), trigger the POST analyze call
          console.log(`Results not found for ${video.id}, triggering analysis...`);
          return this.http.post<any>(analyzeUrl, {}, { params: { sessionId: video.id } }).pipe(
            // 3. After POST finishes, we MUST call GET again to get the actual data
            switchMap(() => this.http.get<any>(resultsUrl))
          );
        }),
        map(result => ({ ...result, videoId: video.id })) 
      );
    });

    forkJoin(checkThenAnalyzeRequests).pipe(
      takeUntilDestroyed(this.destroyRef),
      map(results => this.mapApiToZones(results)),
      delay(0)
    ).subscribe({
      next: (zones) => {
        if (!this.zonesSubject.closed) {
          this.zonesSubject.next(zones);
          this.camerasSubject.next(this.generateMockCameras(zones));
          this.alertsSubject.next(this.generateMockAlerts(zones).slice(0, 3));
        }
      },
      error: (err) => {
        if (err.code !== -205) console.error('Pipeline Error:', err);
      }
    });

  }

  private mapApiToZones(apiData: any[]): Zone[] {
  
    return apiData.map((result, i) => {
      // 1. Get the static metadata for this index
      const meta = this.ZONE_METADATA[i] || this.ZONE_METADATA[0];
      const details = result.details || {};
      
      // 2. Extract values from API (with defaults)
      const peopleCount = Math.round(details.density || 0); // Using density as total count
      const density = Number((peopleCount / meta.area).toFixed(4));
      const avgSpeed = Number((details.flow_magnitude || 0).toFixed(2));
      
      // Determine Risk Level based on your existing logic
      let risk: 'SAFE' | 'MODERATE' | 'RISK' | 'DANGER' = 'SAFE';
      if (density > 100) risk = 'DANGER'; // Example threshold
      else if (density > 50) risk = 'RISK';
      else if (density > 20) risk = 'MODERATE';
  
      return {
        id: meta.id,
        name: meta.name,
        area: meta.area,
        density: density,
        peopleCount: peopleCount,
        riskLevel: risk,
        avgSpeed: avgSpeed,
        bottleneck: !!(details.crowd_pressure > 0.7),
        position: { x: meta.x, y: meta.y },
        videoUrl: result.videoId
      };
    });
  }
  

  private initializeData(): void {
    const initialZones = this.generateMockZones();
    this.zonesSubject.next(initialZones);
    this.camerasSubject.next(this.generateMockCameras(initialZones));
    // this.alertsSubject.next(this.generateMockAlerts(initialZones));
    this.historicalDataSubject.next(this.generateHistoricalData(2));
    // Generate 2-3 static alerts once and push them to the subject
    const initialAlerts = this.generateMockAlerts(initialZones).slice(0, 3);
    this.alertsSubject.next(initialAlerts);
  }

  private startRealTimeUpdates(): void {
    interval(3000).subscribe(() => {
      const currentZones = this.zonesSubject.value;
      const updatedZones = currentZones.map(zone => this.updateZoneData(zone));
      
      this.zonesSubject.next(updatedZones);
      
      // Update cameras
      const currentCameras = this.camerasSubject.value;
      const updatedCameras = currentCameras.map(camera => {
        const zone = updatedZones.find(z => z.id === camera.zoneId);
        // console.log(zone);
        return zone ? { ...camera, currentPeople: zone.peopleCount, videoUrl: zone.videoUrl } : camera;
      });
      this.camerasSubject.next(updatedCameras);

      // // Generate new alerts
      // const newAlerts = this.generateMockAlerts(updatedZones);
      // if (newAlerts.length > 0) {
      //   const currentAlerts = this.alertsSubject.value;
      //   this.alertsSubject.next([...currentAlerts, ...newAlerts]);
      // }

      // Update historical data
      const timestamp = Date.now();
      const newLogs: CrowdLog[] = updatedZones.map(zone => ({
        timestamp,
        zoneId: zone.id,
        density: zone.density,
        speed: zone.avgSpeed,
        peopleCount: zone.peopleCount
      }));
      
      const currentHistory = this.historicalDataSubject.value;
      this.historicalDataSubject.next([...currentHistory, ...newLogs].slice(-500));
    });
  }

  private generateMockZones(): Zone[] {
    const zones = [
      { id: 'A1', name: 'Main Entrance', area: 90, x: 20, y: 20},
      { id: 'A2', name: 'Gate 3', area: 70, x: 70, y: 15 },
      { id: 'B1', name: 'Food Court', area: 50, x: 45, y: 50 },
      { id: 'B2', name: 'Exit 1', area: 40, x: 15, y: 75 },
      { id: 'C1', name: 'Stadium Entry', area: 180, x: 75, y: 70 },
      { id: 'C2', name: 'Parking Area', area: 250, x: 50, y: 30 },
    ];

    return zones.map(zone => {
      const peopleCount = Math.floor(Math.random() * 800) + 50;
      const density = peopleCount / zone.area;
      const avgSpeed = Math.random() * 2 + 0.5;
      
      let riskLevel: 'SAFE' | 'MODERATE' | 'RISK' | 'DANGER';
      if (density < 2) riskLevel = 'SAFE';
      else if (density < 4) riskLevel = 'MODERATE';
      else if (density < 6) riskLevel = 'RISK';
      else riskLevel = 'DANGER';

      return {
        id: zone.id,
        name: zone.name,
        area: zone.area,
        density,
        peopleCount,
        riskLevel,
        avgSpeed,
        bottleneck: density > 5 && avgSpeed < 1,
        position: { x: zone.x, y: zone.y },
        videoUrl: zone.name
      };
    });
  }

  private generateMockCameras(zones: Zone[]): Camera[] {
    return zones.map((zone, index) => ({
      id: `CAM-${String(index + 1).padStart(3, '0')}`,
      name: `Camera ${index + 1}`,
      location: zone.name,
      status: Math.random() > 0.1 ? 'online' : 'offline',
      ipAddress: `192.168.1.${100 + index}`,
      currentPeople: zone.peopleCount,
      zoneId: zone.id,
      videoUrl: zone.videoUrl
    }));
  }

  private generateMockAlerts(zones: Zone[]): Alert[] {
    const alerts: Alert[] = [];
    
    // 1. Natural Alerts (DANGER/RISK zones)
    zones.forEach(zone => {
      if (zone.riskLevel === 'DANGER' || zone.riskLevel === 'RISK') {
        alerts.push(this.createAlertInstance(zone));
      }
    });
  
    // 2. Minimum Guarantee: If less than 2, force top zones into alert state
    if (alerts.length < 2) {
      const densestZones = [...zones]
        .sort((a, b) => b.density - a.density)
        .filter(z => !alerts.some(a => a.zone === z.id)) // Don't duplicate
        .slice(0, 2 - alerts.length);
  
      densestZones.forEach(zone => alerts.push(this.createAlertInstance(zone, true)));
    }
  
    return alerts;
  }
  
  // Helper to keep code clean and generate unique IDs
  private createAlertInstance(zone: Zone, force: boolean = false): Alert {
    const isCritical = zone.riskLevel === 'DANGER' && !force;
    return {
      id: `ALT-${Date.now()}-${zone.id}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date(),
      location: zone.name,
      zone: zone.id,
      riskLevel: isCritical ? 'CRITICAL' : 'HIGH',
      peopleCount: zone.peopleCount,
      density: zone.density,
      message: zone.bottleneck 
        ? `Bottleneck detected: High density with slow movement`
        : isCritical ? `Critical density threshold breached!` : `High density warning`,
      acknowledged: false
    };
  }
  

  private generateHistoricalData(hours: number = 2): CrowdLog[] {
    const logs: CrowdLog[] = [];
    const now = Date.now();
    const interval = 5 * 60 * 1000; // 5 minutes
    const zones = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

    for (let i = hours * 12; i >= 0; i--) {
      const timestamp = now - (i * interval);
      zones.forEach(zoneId => {
        const baseCount = 200 + Math.random() * 400;
        const timeFactor = Math.sin((i / 12) * Math.PI) * 200;
        const peopleCount = Math.floor(baseCount + timeFactor);
        const area = 150 + Math.random() * 100;
        
        logs.push({
          timestamp,
          zoneId,
          density: peopleCount / area,
          speed: Math.random() * 2 + 0.5,
          peopleCount
        });
      });
    }

    return logs;
  }

  private updateZoneData(zone: Zone): Zone {
    const change = (Math.random() - 0.5) * 20;
    const newPeopleCount = Math.max(10, Math.floor(zone.peopleCount + change));
    const newDensity = newPeopleCount / zone.area;
    const speedChange = (Math.random() - 0.5) * 0.3;
    const newSpeed = Math.max(0.2, Math.min(3, zone.avgSpeed + speedChange));
    
    let riskLevel: 'SAFE' | 'MODERATE' | 'RISK' | 'DANGER';
    if (newDensity < 2) riskLevel = 'SAFE';
    else if (newDensity < 4) riskLevel = 'MODERATE';
    else if (newDensity < 6) riskLevel = 'RISK';
    else riskLevel = 'DANGER';

    return {
      ...zone,
      peopleCount: newPeopleCount,
      density: newDensity,
      avgSpeed: newSpeed,
      riskLevel,
      bottleneck: newDensity > 5 && newSpeed < 1
    };
  }

  acknowledgeAlert(alertId: string): void {
    const currentAlerts = this.alertsSubject.value;
    const updatedAlerts = currentAlerts.map(alert =>
      alert.id === alertId ? { ...alert, acknowledged: true } : alert
    );
    this.alertsSubject.next(updatedAlerts);
  }

  dismissAlert(alertId: string): void {
    const currentAlerts = this.alertsSubject.value;
    const updatedAlerts = currentAlerts.filter(alert => alert.id !== alertId);
    this.alertsSubject.next(updatedAlerts);
  }

  // Method to update the state
  setActiveCamera(camera: Camera | null): void {
    this.activeCamera.set(camera);
  }
}
