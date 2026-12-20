import { useState } from 'react';
import { AdjustmentsCard } from './adjustments-card';
import { BalanceLoader } from './balance-card';
import { memberBalanceQuery } from './use-absence-queries';

/** A member's vacation account and its corrections, as the worker page shows them. */
export function MemberVacation({
  businessId,
  storeId,
  memberId,
  canEdit,
}: {
  businessId: string;
  storeId: string;
  memberId: string;
  canEdit: boolean;
}) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  return (
    <>
      <BalanceLoader
        query={memberBalanceQuery(businessId, storeId, memberId, year)}
        year={year}
        onYearChange={setYear}
      />
      <AdjustmentsCard
        businessId={businessId}
        storeId={storeId}
        memberId={memberId}
        year={year}
        canEdit={canEdit}
      />
    </>
  );
}
