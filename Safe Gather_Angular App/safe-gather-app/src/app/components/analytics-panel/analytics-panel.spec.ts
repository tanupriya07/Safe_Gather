import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AnalyticsPanel } from './analytics-panel';

describe('AnalyticsPanel', () => {
  let component: AnalyticsPanel;
  let fixture: ComponentFixture<AnalyticsPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(AnalyticsPanel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
