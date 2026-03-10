import { Component, input, signal, computed, effect, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Camera, Zone } from '../../models/crowd.model';
import { FormsModule } from '@angular/forms';
import { CrowdDataService } from '../../services/crowd-data';

interface DetectionBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

@Component({
  selector: 'app-camera-feed-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './camera-feed-panel.html',
  styleUrl: './camera-feed-panel.scss'
})
export class CameraFeedPanelComponent implements OnDestroy {
  /** 
   * Inputs using the new Signal-based Input API (Angular 17.2+)
   */
  cameras = input.required<Camera[]>();
  zones = input.required<Zone[]>();

  /** 
   * Internal State Signals 
   */
  selectedCamera = signal<Camera | null>(null);
  detectionBoxes = signal<DetectionBox[]>([]);
  private intervalId: any;

  /** 
   * Computed signals (Automatically updates when dependencies change)
   */
  onlineCount = computed(() => 
    this.cameras().filter(c => c.status === 'online').length
  );
  
  currentZone = computed(() => {
    const cam = this.selectedCamera();
    return this.zones().find(z => z.id === cam?.zoneId);
  });

  constructor(private crowdData: CrowdDataService) {
    /**
     * EFFECT 1: Initialize the default camera once data is loaded
     */
    
    effect(() => {
      const currentCams = this.cameras();
      const selected = this.selectedCamera();
  
      // Auto-select default camera when data first loads
      if (!selected && currentCams.length > 0) {
        const defaultCam = currentCams.find(c => c.status === 'online') ?? currentCams[0];
        this.selectedCamera.set(defaultCam);
        return; // Let the effect re-run with the new selected value
      }
    });
    // console.log(this.cameras)
  }

  // ngOnInit() {
  //   console.log('cameras:', this.cameras());
  // }
  /**
   * Updates the selected camera in the state
   */
  selectCamera(camera: Camera): void {
    console.log(camera);
    this.selectedCamera.set(camera);
    this.crowdData.setActiveCamera(camera); // Emit to other components
  }

  /**
   * Simulation Logic: Generates random bounding boxes
   */
  // private startSimulation(): void {
  //   this.intervalId = setInterval(() => {
  //     // Generate 5-15 random person detection boxes
  //     const boxes: DetectionBox[] = Array.from({ 
  //       length: Math.floor(Math.random() * 10) + 5 
  //     }, () => ({
  //       x: Math.random() * 80,
  //       y: Math.random() * 70,
  //       w: 8 + Math.random() * 4,
  //       h: 12 + Math.random() * 6
  //     }));
      
  //     this.detectionBoxes.set(boxes);
  //   }, 2000);
  // }

  // private stopSimulation(): void {
  //   if (this.intervalId) {
  //     clearInterval(this.intervalId);
  //   }
  // }

  /**
   * Cleanup when component is destroyed to prevent memory leaks
   */
  ngOnDestroy(): void {
    // this.stopSimulation();
  }
}
