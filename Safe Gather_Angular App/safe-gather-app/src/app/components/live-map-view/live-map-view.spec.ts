import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LiveMapView } from './live-map-view';

describe('LiveMapView', () => {
  let component: LiveMapView;
  let fixture: ComponentFixture<LiveMapView>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LiveMapView],
    }).compileComponents();

    fixture = TestBed.createComponent(LiveMapView);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
