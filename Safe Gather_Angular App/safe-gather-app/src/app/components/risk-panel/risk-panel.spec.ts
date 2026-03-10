import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RiskPanel } from './risk-panel';

describe('RiskPanel', () => {
  let component: RiskPanel;
  let fixture: ComponentFixture<RiskPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RiskPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(RiskPanel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
