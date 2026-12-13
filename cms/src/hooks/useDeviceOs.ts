import { useState } from 'react'

export type DeviceOs = 'ios' | 'android'

const KEY = 'cms.previewOs'
function readOs(): DeviceOs {
  try {
    return localStorage.getItem(KEY) === 'ios' ? 'ios' : 'android'
  } catch {
    return 'android'
  }
}

/**
 * Which phone the previews show. Remembered across pages so staff who check on iPhone keep seeing
 * iPhone. Android is the default because most of our learners use it.
 */
export function useDeviceOs(): [DeviceOs, (os: DeviceOs) => void] {
  const [os, setOs] = useState<DeviceOs>(readOs)
  const set = (v: DeviceOs) => {
    setOs(v)
    try {
      localStorage.setItem(KEY, v)
    } catch {
      // Private mode or storage off: the choice just isn't remembered.
    }
  }
  return [os, set]
}

