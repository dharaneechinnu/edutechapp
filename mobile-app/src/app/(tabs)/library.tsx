import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

/**
 * The Library tab is now Courses. Notifications, in-app messages and links from older versions still
 * point at /library, so they land on the right place instead of a blank screen.
 */
export default function LibraryMoved() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  if (tab === 'mylist') return <Redirect href="/saved" />;
  if (tab === 'notes') return <Redirect href="/courses?tab=notes" />;
  return <Redirect href="/courses" />;
}
