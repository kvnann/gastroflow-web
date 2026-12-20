import { defaultWorkingWeekdays, type Weekday } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { contractsQuery } from '@/features/contracts/use-contract-queries';

const fallbackDays = 5;

/**
 * The weekdays a member works on `date`, from the contract valid then. Falls back to Monday to
 * Friday when the contract is not readable for this user; the API counts with the real one.
 */
export function useWorkingWeekdays(
  businessId: string,
  memberId: string | null,
  date: string,
): Weekday[] {
  const { data } = useQuery({
    ...contractsQuery(businessId, memberId ?? ''),
    enabled: memberId !== null,
    retry: false,
  });
  const contract = data?.find(
    (candidate) =>
      candidate.validFrom <= date && (candidate.validTo === null || candidate.validTo >= date),
  );
  if (!contract) return defaultWorkingWeekdays(fallbackDays);
  return (
    (contract.workingWeekdays as Weekday[] | null) ??
    defaultWorkingWeekdays(contract.workingDaysPerWeek)
  );
}
