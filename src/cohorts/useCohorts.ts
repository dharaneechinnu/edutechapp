import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { hasApi, isAuthed } from '@/api/client';
import { api, type CohortSummary } from '@/api/endpoints';

/** The learner's cohorts, refreshed whenever the screen comes into view. */
export function useCohorts() {
  const [list, setList] = useState<CohortSummary[] | null>(hasApi && isAuthed() ? null : []);
  const reload = useCallback(async () => {
    if (!hasApi || !isAuthed()) return setList([]);
    try {
      setList((await api.cohorts()).cohorts);
    } catch {
      setList((l) => l ?? []);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { list, reload, setList };
}
