import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CrowdLog, Zone } from '../../models/crowd.model';

interface ChartDataPoint {
  time: string;
  density: number;
  people: number;
  speed: number;
  label?: string;
}

@Component({
  selector: 'app-analytics-panel',
  imports: [CommonModule],
  templateUrl: './analytics-panel.html',
  styleUrl: './analytics-panel.scss',
})
// export class AnalyticsPanel {}
export class AnalyticsPanel implements OnChanges {
  @Input() historicalData: CrowdLog[] = [];
  @Input() zones: Zone[] = [];

  chartData: ChartDataPoint[] = [];
  selectedMetric: 'density' | 'people' | 'speed' = 'density';
  timeRange: '15m' | '30m' | '1h' | '2h' = '30m';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['historicalData'] || changes['zones']) {
      this.updateChartData();
    }
  }

  private updateChartData(): void {
    if (this.historicalData.length === 0) return;

    const now = Date.now();
    const rangeMs = this.getTimeRangeMs();
    const startTime = now - rangeMs;

    // Filter data by time range and aggregate
    const filteredData = this.historicalData.filter(log => log.timestamp >= startTime);
    
    // Group by time intervals (5 minutes)
    const intervalMs = 5 * 60 * 1000;
    const groupedData = new Map<number, CrowdLog[]>();

    filteredData.forEach(log => {
      const intervalKey = Math.floor(log.timestamp / intervalMs) * intervalMs;
      if (!groupedData.has(intervalKey)) {
        groupedData.set(intervalKey, []);
      }
      groupedData.get(intervalKey)!.push(log);
    });

    // Convert to chart data
    this.chartData = Array.from(groupedData.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([timestamp, logs]) => {
        const avgDensity = logs.reduce((sum, log) => sum + log.density, 0) / logs.length;
        const totalPeople = logs.reduce((sum, log) => sum + log.peopleCount, 0);
        const avgSpeed = logs.reduce((sum, log) => sum + log.speed, 0) / logs.length;

        return {
          time: this.formatTime(timestamp),
          density: avgDensity,
          people: totalPeople,
          speed: avgSpeed,
          label: this.formatTimeLabel(timestamp)
        };
      });
  }

  private getTimeRangeMs(): number {
    switch (this.timeRange) {
      case '15m': return 15 * 60 * 1000;
      case '30m': return 30 * 60 * 1000;
      case '1h': return 60 * 60 * 1000;
      case '2h': return 2 * 60 * 60 * 1000;
      default: return 30 * 60 * 1000;
    }
  }

  private formatTime(timestamp: number): string {
    const date = new Date(timestamp);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  private formatTimeLabel(timestamp: number): string {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }

  selectMetric(metric: 'density' | 'people' | 'speed'): void {
    this.selectedMetric = metric;
  }

  selectTimeRange(range: string): void {
    this.timeRange = range as '15m' | '30m' | '1h' | '2h';
    this.updateChartData();
  }

  getMetricValue(dataPoint: ChartDataPoint): number {
    return dataPoint[this.selectedMetric];
  }

  getMetricLabel(): string {
    switch (this.selectedMetric) {
      case 'density': return 'Density (p/m²)';
      case 'people': return 'Total People';
      case 'speed': return 'Avg Speed (m/s)';
      default: return '';
    }
  }

  getMetricColor(): string {
    switch (this.selectedMetric) {
      case 'density': return 'rgb(59, 130, 246)';
      case 'people': return 'rgb(168, 85, 247)';
      case 'speed': return 'rgb(34, 197, 94)';
      default: return 'rgb(156, 163, 175)';
    }
  }

  // Calculate statistics
  get averageValue(): number {
    if (this.chartData.length === 0) return 0;
    const sum = this.chartData.reduce((acc, d) => acc + this.getMetricValue(d), 0);
    return sum / this.chartData.length;
  }

  get maxValue(): number {
    if (this.chartData.length === 0) return 0;
    return Math.max(...this.chartData.map(d => this.getMetricValue(d)));
  }

  get minValue(): number {
    if (this.chartData.length === 0) return 0;
    return Math.min(...this.chartData.map(d => this.getMetricValue(d)));
  }

  get currentValue(): number {
    if (this.chartData.length === 0) return 0;
    return this.getMetricValue(this.chartData[this.chartData.length - 1]);
  }

  get trend(): 'up' | 'down' | 'stable' {
    if (this.chartData.length < 2) return 'stable';
    const recent = this.chartData.slice(-5);
    const firstValue = this.getMetricValue(recent[0]);
    const lastValue = this.getMetricValue(recent[recent.length - 1]);
    const change = ((lastValue - firstValue) / firstValue) * 100;
    
    if (change > 5) return 'up';
    if (change < -5) return 'down';
    return 'stable';
  }

  get trendPercentage(): number {
    if (this.chartData.length < 2) return 0;
    const recent = this.chartData.slice(-5);
    const firstValue = this.getMetricValue(recent[0]);
    const lastValue = this.getMetricValue(recent[recent.length - 1]);
    return ((lastValue - firstValue) / firstValue) * 100;
  }

  // SVG Chart calculations
  getChartHeight(): number {
    return 200;
  }

  getChartWidth(): number {
    return 600;
  }

  getChartPath(): string {
    if (this.chartData.length === 0) return '';

    const width = this.getChartWidth();
    const height = this.getChartHeight();
    const padding = 20;

    const maxVal = this.maxValue;
    const minVal = this.minValue;
    const range = maxVal - minVal || 1;

    const points = this.chartData.map((d, i) => {
      const x = padding + (i / (this.chartData.length - 1 || 1)) * (width - 2 * padding);
      const y = height - padding - ((this.getMetricValue(d) - minVal) / range) * (height - 2 * padding);
      return `${x},${y}`;
    });

    return `M ${points.join(' L ')}`;
  }

  getChartAreaPath(): string {
    if (this.chartData.length === 0) return '';

    const path = this.getChartPath();
    const width = this.getChartWidth();
    const height = this.getChartHeight();

    return `${path} L ${width - 20},${height - 20} L 20,${height - 20} Z`;
  }

  getChartPoints(): Array<{ x: number; y: number; value: number; time: string }> {
    if (this.chartData.length === 0) return [];

    const width = this.getChartWidth();
    const height = this.getChartHeight();
    const padding = 20;

    const maxVal = this.maxValue;
    const minVal = this.minValue;
    const range = maxVal - minVal || 1;

    return this.chartData.map((d, i) => {
      const x = padding + (i / (this.chartData.length - 1 || 1)) * (width - 2 * padding);
      const y = height - padding - ((this.getMetricValue(d) - minVal) / range) * (height - 2 * padding);
      return {
        x,
        y,
        value: this.getMetricValue(d),
        time: d.label || d.time
      };
    });
  }

  getYAxisLabels(): number[] {
    const max = this.maxValue;
    const min = this.minValue;
    const range = max - min;
    const step = range / 4;
    
    return [
      min,
      min + step,
      min + step * 2,
      min + step * 3,
      max
    ];
  }

  getXAxisLabels(): string[] {
    if (this.chartData.length === 0) return [];
    const step = Math.ceil(this.chartData.length / 6);
    return this.chartData
      .filter((_, i) => i % step === 0)
      .map(d => d.time);
  }

  // Zone statistics
  get topZonesByDensity(): Array<{ zone: Zone; avgDensity: number }> {
    if (this.zones.length === 0) return [];
    
    return this.zones
      .map(zone => ({
        zone,
        avgDensity: zone.density
      }))
      .sort((a, b) => b.avgDensity - a.avgDensity)
      .slice(0, 3);
  }

  get totalPeopleCount(): number {
    return this.zones.reduce((sum, zone) => sum + zone.peopleCount, 0);
  }

  get averageDensity(): number {
    if (this.zones.length === 0) return 0;
    const totalDensity = this.zones.reduce((sum, zone) => sum + zone.density, 0);
    return totalDensity / this.zones.length;
  }
}
