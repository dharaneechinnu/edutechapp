// Learn more: https://docs.expo.dev/guides/customizing-metro/
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The repo also holds the Django backend and the React CMS; keep Metro out of them.
const escape = (p) => p.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&');
config.resolver.blockList = ['backend', 'cms', 'android', 'dist'].map(
  (dir) => new RegExp(`^${escape(path.join(__dirname, dir))}[/\\\\].*`)
);

module.exports = config;
