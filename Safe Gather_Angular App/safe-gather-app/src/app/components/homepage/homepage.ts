import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, Subscription, takeUntil } from 'rxjs';
import { Header } from '../header/header';
import { LiveMapView } from '../live-map-view/live-map-view';
import { RiskPanel } from '../risk-panel/risk-panel';
import { CrowdDataService } from '../../services/crowd-data';
import { Zone, Camera, Alert, CrowdLog } from '../../models/crowd.model';
import { CameraFeedPanelComponent } from '../camera-feed-panel/camera-feed-panel';
import { AnalyticsPanel } from '../analytics-panel/analytics-panel';
import { AlertPanelComponent } from '../alert-panel/alert-panel';
// import { Header } from '../components/header/header';
// import { LiveMapView} from '../components/live-map-view/live-map-view';
// import { RiskPanel } from '../components/risk-panel/risk-panel';
// import { CrowdData } from '../services/crowd-data.service';
// import { Zone, Camera, Alert, CrowdLog } from '../models/crowd.model';

@Component({
  selector: 'app-homepage',
  imports: [
    CommonModule,
    Header,
    LiveMapView,
    RiskPanel,
    CameraFeedPanelComponent,
    AnalyticsPanel,
    AlertPanelComponent
  ],
  templateUrl: './homepage.html',
  styleUrl: './homepage.scss',
})
export class Homepage {
  zones: Zone[] = [];
  cameras: Camera[] = [];
  alerts: Alert[] = [];
  historicalData: CrowdLog[] = [];
  selectedZone?: Zone;
  lastUpdate: Date = new Date();
  public isNotificationsOpen = false;
  
  private destroy$ = new Subject<void>();
  private dataSub?: Subscription;

  constructor(private crowdData: CrowdDataService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    // 1. Single unified subscription for Zones to handle the UI sync
    this.dataSub = this.crowdData.zones$
      .pipe(takeUntil(this.destroy$))
      .subscribe(zones => {
        // Use Promise.resolve() to push the update to the next microtask
        // This is the most reliable way to kill NG0100
        Promise.resolve().then(() => {
          this.zones = zones;
          this.lastUpdate = new Date();
          
          // Only trigger detection AFTER properties are assigned
          this.cdr.detectChanges(); 
        });
      });
  
    // 2. Other subscriptions (Remove detectChanges from these)
    this.crowdData.cameras$
      .pipe(takeUntil(this.destroy$))
      .subscribe(cameras => this.cameras = cameras);
  
    this.crowdData.alerts$
      .pipe(takeUntil(this.destroy$))
      .subscribe(alerts => this.alerts = alerts);
  
    this.crowdData.historicalData$
      .pipe(takeUntil(this.destroy$))
      .subscribe(data => this.historicalData = data);
  
    // 3. Kick off the heavy work
    setTimeout(() => {
      console.log("Fetching data")
      this.crowdData.fetchLiveAnalysis();
    }, 100);
    // console.log(this.zones)
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.dataSub?.unsubscribe();
  }

  onZoneClick(zone: Zone): void {
    this.selectedZone = zone;
  }

  onAcknowledgeAlert(alertId: string): void {
    this.crowdData.acknowledgeAlert(alertId);
  }

  onDismissAlert(alertId: string): void {
    this.crowdData.dismissAlert(alertId);
  }

  get activeAlerts(): Alert[] {
    return this.alerts.filter(a => !a.acknowledged);
  }
}
