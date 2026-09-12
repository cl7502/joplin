import { notePinColorFromUserData, notePinColorFromUserDataString, NOTE_PIN_COLOR_NAMESPACE, PRESET_COLORS } from './notePinColor';
import { UserData } from '../../services/database/types';

describe('notePinColor', () => {
	test('should return pinned and color from a user_data string', () => {
		const userData = JSON.stringify({
			[NOTE_PIN_COLOR_NAMESPACE]: {
				pinned: { v: true, t: 123 },
				color: { v: 'red', t: 456 },
			},
		});

		const info = notePinColorFromUserDataString(userData);

		expect(info).toEqual({ pinned: true, pinTime: 123, color: 'red' });
	});

	test('should ignore deleted entries', () => {
		const userData: UserData = {
			[NOTE_PIN_COLOR_NAMESPACE]: {
				pinned: { v: true, t: 123, d: 1 },
				color: { v: 'red', t: 456, d: 1 },
			},
		};

		const info = notePinColorFromUserData(userData);

		expect(info).toEqual({ pinned: false, pinTime: 0, color: null });
	});

	test('should not treat a non-deleted false value as pinned', () => {
		const userData: UserData = {
			[NOTE_PIN_COLOR_NAMESPACE]: {
				pinned: { v: false, t: 123 },
			},
		};

		const info = notePinColorFromUserData(userData);

		expect(info).toEqual({ pinned: false, pinTime: 123, color: null });
	});

	test('should return empty info for missing or invalid data', () => {
		expect(notePinColorFromUserDataString('')).toEqual({ pinned: false, pinTime: 0, color: null });
		expect(notePinColorFromUserDataString('not json')).toEqual({ pinned: false, pinTime: 0, color: null });
	});

	test('should return empty info for empty or null data', () => {
		expect(notePinColorFromUserDataString(JSON.stringify({}))).toEqual({ pinned: false, pinTime: 0, color: null });
		expect(notePinColorFromUserDataString('null')).toEqual({ pinned: false, pinTime: 0, color: null });
		expect(notePinColorFromUserData({} as UserData)).toEqual({ pinned: false, pinTime: 0, color: null });
	});

	test('should return empty info when only other namespaces are present', () => {
		const userData: UserData = {
			otherNamespace: { someKey: { v: 1, t: 1 } },
		};
		expect(notePinColorFromUserData(userData)).toEqual({ pinned: false, pinTime: 0, color: null });
	});

	test('should have unique preset color keys with a background css', () => {
		const keys = PRESET_COLORS.map(c => c.key);
		expect(new Set(keys).size).toBe(keys.length);

		for (const color of PRESET_COLORS) {
			expect(color.css).toMatch(/^rgba\(/);
			expect(color.label()).toBeTruthy();
		}
	});
});
