import { TestBed } from '@angular/core/testing';

import { CrowdDataService } from './crowd-data';

describe('crowdDataService', () => {
  let service: CrowdDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CrowdDataService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
