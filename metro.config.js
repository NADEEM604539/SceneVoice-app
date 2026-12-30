// Metro bundler config.
// Native build folders inside node_modules (e.g. react-native-svg/android/build) are created and
// deleted by Gradle. If Metro watches them while they disappear, it crashes with ENOENT. Ignore them.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.resolver.blockList = [
  /node_modules[\\/][^\\/]+[\\/]android[\\/]build[\\/].*/,
  /node_modules[\\/][^\\/]+[\\/]ios[\\/]build[\\/].*/,
  /node_modules[\\/][^\\/]+[\\/]\.cxx[\\/].*/,
];

module.exports = config;
