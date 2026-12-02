import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { isAuthed } from '@/api/client';
import { api, type MyCertificate } from '@/api/endpoints';

/** The learner's certificates from the server, fetched each time the screen comes into view. */
export function useCertificates() {
  const [list, setList] = useState<MyCertificate[] | null>(isAuthed() ? null : []);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!isAuthed()) return setList([]);
    try {
      setList((await api.certificates()).certificates);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { list, error, reload, setList };
}
