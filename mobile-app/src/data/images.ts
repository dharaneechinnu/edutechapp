import type { ImageSource } from 'expo-image';

// A bundled asset (require) or a remote { uri }. Uses expo-image's type because
// React Native's ImageSourcePropType allows readonly arrays, which expo-image rejects.
export type AppImage = ImageSource | number;

export const images = {
  heroLogin: require('../../assets/images/hero-login.jpg') as AppImage,
  avatarUser: require('../../assets/images/av-user.jpg') as AppImage,
  cover: {
    cpp: require('../../assets/images/cover-cpp.jpg') as AppImage,
    ds: require('../../assets/images/cover-ds.jpg') as AppImage,
    da: require('../../assets/images/cover-da.jpg') as AppImage,
    fs: require('../../assets/images/cover-fs.jpg') as AppImage,
    ai: require('../../assets/images/cover-ai.jpg') as AppImage,
  },
};
