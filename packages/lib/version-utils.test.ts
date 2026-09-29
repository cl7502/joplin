import { versionForComparison } from './version-utils';

describe('version-utils', () => {
	test.each([
		['3.7.21-3', '3.7.21'],
		['3.7.21-1', '3.7.21'],
		['3.7.21-beta.1', '3.7.21'],
		['3.7.21.1', '3.7.21.1'],
		['3.7.21', '3.7.21'],
	])('should reduce a version to its release part - %s', (version, expected) => {
		expect(versionForComparison(version)).toBe(expected);
	});
});
