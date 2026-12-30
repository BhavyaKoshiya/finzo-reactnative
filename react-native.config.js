// Leaves react-native-fast-shadow out of C++ autolinking; RN's legacy view-manager interop
// renders ShadowedView instead. Added when newArchEnabled=false meant its JNI folder was never
// generated. The folder exists with newArchEnabled=true, but autolinking it is untested.
module.exports = {
  dependencies: {
    'react-native-fast-shadow': {
      platforms: {
        android: {
          libraryName: null,
          componentDescriptors: null,
          cmakeListsPath: null,
        },
      },
    },
  },
};
