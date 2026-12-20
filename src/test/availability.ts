import type {
  AvailabilityOverview,
  AvailabilityRequest,
  AvailabilityResponse,
  MyAvailabilityRequest,
} from '@kvnann/gastroflow-contracts';
import { storeId, testId } from './fixtures';

/** An availability request of the default store covering two weeks from Monday 2026-12-21. */
export function testRequest(spec: Partial<AvailabilityRequest> = {}): AvailabilityRequest {
  return {
    id: testId(800),
    storeId,
    from: '2026-12-21',
    to: '2027-01-03',
    deadline: '2026-12-10T17:00:00.000Z',
    note: null,
    status: 'open',
    closedAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    createdBy: { memberId: testId(900), name: 'Jonas Weber' },
    memberCount: 3,
    responseCount: 1,
    version: 1,
    ...spec,
  };
}

export function testResponse(spec: Partial<AvailabilityResponse> = {}): AvailabilityResponse {
  return {
    id: testId(810),
    requestId: testId(800),
    memberId: testId(900),
    days: [],
    note: null,
    submittedAt: '2026-12-02T08:00:00.000Z',
    updatedAt: '2026-12-02T08:00:00.000Z',
    version: 1,
    ...spec,
  };
}

export function testMyRequest(spec: Partial<MyAvailabilityRequest> = {}): MyAvailabilityRequest {
  return { ...testRequest(), storeName: 'Stammhaus', myResponse: null, ...spec };
}

export function testOverview(
  request: AvailabilityRequest,
  members: AvailabilityOverview['members'],
): AvailabilityOverview {
  return { request, members };
}
