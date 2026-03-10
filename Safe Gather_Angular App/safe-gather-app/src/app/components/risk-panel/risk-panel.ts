import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Zone } from '../../models/crowd.model';

@Component({
  selector: 'app-risk-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './risk-panel.html',
  styleUrls: ['./risk-panel.scss']
})
export class RiskPanel {
  @Input() zones: Zone[] = [];

  get overallRisk(): number {
    // console.log(this.zones)
    if (this.zones.length === 0) return 0;
    const riskValues = { SAFE: 0, MODERATE: 1, RISK: 2, DANGER: 3 };
    const avgRisk = this.zones.reduce((acc, zone) => acc + riskValues[zone.riskLevel], 0) / this.zones.length;
    return (avgRisk / 3) * 100;
  }

  get dangerZones(): Zone[] {
    return this.zones.filter(z => z.riskLevel === 'DANGER');
  }

  get riskZones(): Zone[] {
    return this.zones.filter(z => z.riskLevel === 'RISK');
  }

  get moderateZones(): Zone[] {
    return this.zones.filter(z => z.riskLevel === 'MODERATE')
  }

  get bottleneckZones(): Zone[] {
    return this.zones.filter(z => z.bottleneck);
  }

  get mostCrowdedZone(): Zone | null {
    if (this.zones.length === 0) return null;
    return this.zones.reduce((max, zone) => zone.peopleCount > max.peopleCount ? zone : max);
  }

  get maxDensity(): number {
    if (this.zones.length === 0) return 0;
    return Math.max(...this.zones.map(z => z.density), 0);
  }

  get maxDensityZone(): Zone | undefined {
    return this.zones.find(z => z.density === this.maxDensity);
  }

  getRiskColor(score: number): string {
    // console.log(score)
    if (score < 25) return '#22c55e'; //Green
    if (score < 50) return '#eab308'; //Yellow
    if (score < 75) return '#f97316'; //Orange
    return '#ef4444'; //Red
  }

  getRiskLabel(score: number): string {
    if (score < 25) return 'SAFE';
    if (score < 50) return 'MODERATE';
    if (score < 75) return 'HIGH RISK';
    return 'CRITICAL';
  }

  getRiskBgColor(score: number): string {
    if (score < 25) return 'bg-green-500';
    if (score < 50) return 'bg-yellow-500';
    if (score < 75) return 'bg-orange-500';
    return 'bg-red-500';
  }

  get isAllSafe(): boolean {
    return this.dangerZones.length === 0 && 
           this.riskZones.length === 0 && 
           this.moderateZones.length === 0 &&
           this.bottleneckZones.length === 0;
  }
}
