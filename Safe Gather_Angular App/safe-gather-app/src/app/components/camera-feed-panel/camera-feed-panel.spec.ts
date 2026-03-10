import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CameraFeedPanel } from './camera-feed-panel';

describe('CameraFeedPanel', () => {
  let component: CameraFeedPanel;
  let fixture: ComponentFixture<CameraFeedPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CameraFeedPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(CameraFeedPanel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
