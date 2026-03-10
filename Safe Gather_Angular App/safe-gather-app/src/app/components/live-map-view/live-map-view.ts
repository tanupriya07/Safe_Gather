import { Component, Input, Output, EventEmitter, Signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Camera, Zone } from '../../models/crowd.model';
import { CrowdDataService } from '../../services/crowd-data';

@Component({
  selector: 'app-live-map-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './live-map-view.html',
  styleUrls: ['./live-map-view.scss']
})
export class LiveMapView {
  @Input() zones: Zone[] = [];
  @Input() selectedZoneId?: string;
  @Output() zoneClick = new EventEmitter<Zone>();
  activeCamera!: Signal<Camera | null>;

  constructor(protected crowdData: CrowdDataService) {
    this.activeCamera = this.crowdData.activeCamera;
  }

  getRiskColor(level: string): string {
    switch (level) {
      case 'SAFE': return '#10b981';
      case 'MODERATE': return '#fbbf24';
      case 'RISK': return '#f97316';
      case 'DANGER': return '#ef4444';
      default: return '#6b7280';
    }
  }

  getRiskIcon(level: string): string {
    switch (level) {
      case 'SAFE': return 'check-circle';
      case 'MODERATE': return 'alert-circle';
      case 'RISK': return 'alert-triangle';
      case 'DANGER': return 'x-circle';
      default: return 'alert-circle';
    }
  }

  onZoneClick(zone: Zone): void {
    this.zoneClick.emit(zone);
  }

  isSelected(zone: Zone): boolean {
    return this.selectedZoneId === zone.id;
  }

  // clearSelection() {
  //   this.crowdData.setActiveCamera(null); // No error here
  // }

  // currentStreamUrl = computed(() => {
  //   const camera = this.activeCamera();
  //   return camera ? camera. : null;
  // });

  getVideoUrl(videoId: string): string {
    return `https://safegatherhub1164656247.blob.core.windows.net/kumbh-footage/${videoId}.mp4`;
  }

  getZoneForCamera(camera: Camera): Zone | undefined {
    return this.zones.find(z => z.id === camera.zoneId);
  }

}
