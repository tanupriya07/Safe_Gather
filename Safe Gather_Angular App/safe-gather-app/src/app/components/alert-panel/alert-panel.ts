import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Alert } from '../../models/crowd.model';

@Component({
  selector: 'app-alert-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './alert-panel.html',
  styleUrls: ['./alert-panel.scss']
})
export class AlertPanelComponent {
  @Input() alerts: Alert[] = [];
  @Output() acknowledgeAlert = new EventEmitter<string>();
  @Output() dismissAlert = new EventEmitter<string>();

  isPanelOpen = false;

  togglePanel(): void {
    this.isPanelOpen = !this.isPanelOpen;
  }

  closePanel(): void {
    this.isPanelOpen = false;
  }

  onAcknowledge(alertId: string, event: Event): void {
    event.stopPropagation();
    this.acknowledgeAlert.emit(alertId);
  }

  onDismiss(alertId: string, event: Event): void {
    event.stopPropagation();
    this.dismissAlert.emit(alertId);
  }

  get unacknowledgedAlerts(): Alert[] {
    return this.alerts.filter(alert => !alert.acknowledged);
  }

  get acknowledgedAlerts(): Alert[] {
    return this.alerts.filter(alert => alert.acknowledged);
  }

  get criticalCount(): number {
    return this.unacknowledgedAlerts.filter(a => a.riskLevel === 'CRITICAL').length;
  }

  get highCount(): number {
    return this.unacknowledgedAlerts.filter(a => a.riskLevel === 'HIGH').length;
  }

  getRiskBgColor(riskLevel: string): string {
    return riskLevel === 'CRITICAL' ? 'bg-red-900' : 'bg-orange-900';
  }

  getRiskBorderColor(riskLevel: string): string {
    return riskLevel === 'CRITICAL' ? 'border-red-500' : 'border-orange-500';
  }

  getRiskTextColor(riskLevel: string): string {
    return riskLevel === 'CRITICAL' ? 'text-red-500' : 'text-orange-500';
  }

  getRiskBadgeColor(riskLevel: string): string {
    return riskLevel === 'CRITICAL' ? 'bg-red-500' : 'bg-orange-500';
  }

  getTimeSince(timestamp: Date): string {
    const now = new Date();
    const alertTime = new Date(timestamp);
    const diffMs = now.getTime() - alertTime.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  }
}
