import type { StaffingWindow } from '@kvnann/gastroflow-contracts';

/** A staffing window while it is edited; `headcount` stays text until it is applied. */
export interface WindowDraft {
  startTime: string;
  endTime: string;
  headcount: string;
  description: string;
}

export const emptyWindow: WindowDraft = {
  startTime: '',
  endTime: '',
  headcount: '1',
  description: '',
};

export function toDraft(window: StaffingWindow): WindowDraft {
  return {
    startTime: window.startTime,
    endTime: window.endTime,
    headcount: String(window.headcount),
    description: window.description ?? '',
  };
}

/** The window as the API takes it; the contract schema decides whether it is valid. */
export function fromDraft(draft: WindowDraft): StaffingWindow {
  return {
    startTime: draft.startTime,
    endTime: draft.endTime,
    headcount: draft.headcount.trim() === '' ? Number.NaN : Number(draft.headcount),
    description: draft.description.trim() === '' ? null : draft.description.trim(),
  };
}
