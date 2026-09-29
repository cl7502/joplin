// A locally built version carries a pre-release tag (e.g. "3.7.21-3") which semver
// sorts below the public release of the same number, so it would be treated as older
// than X.Y.Z by any version check. Comparing the release part only means a local build
// of X.Y.Z satisfies an X.Y.Z requirement, and is only outdated once the other version
// moves to a higher number.
// eslint-disable-next-line import/prefer-default-export -- the filename describes a category; the function has its own meaningful name
export const versionForComparison = (version: string) => version.split('-')[0];
