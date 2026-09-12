import { UserData } from '../../services/database/types';
import { _ } from '../../locale';
import { ModelType } from '../../BaseModel';
import { deleteItemUserData, setItemUserData } from './userData';

export const NOTE_PIN_COLOR_NAMESPACE = 'joplin.notePinColor';
export const PINNED_KEY = 'pinned';
export const COLOR_KEY = 'color';

export interface PresetColor {
	key: string;
	label: () => string;
	css: string;
}

export const PRESET_COLORS: PresetColor[] = [
	{ key: 'red', label: () => _('Red'), css: 'rgba(242, 139, 130, 0.4)' },
	{ key: 'orange', label: () => _('Orange'), css: 'rgba(251, 188, 4, 0.4)' },
	{ key: 'yellow', label: () => _('Yellow'), css: 'rgba(255, 244, 117, 0.4)' },
	{ key: 'green', label: () => _('Green'), css: 'rgba(204, 255, 144, 0.4)' },
	{ key: 'blue', label: () => _('Blue'), css: 'rgba(174, 203, 250, 0.4)' },
	{ key: 'purple', label: () => _('Purple'), css: 'rgba(215, 174, 251, 0.4)' },
	{ key: 'gray', label: () => _('Gray'), css: 'rgba(232, 234, 237, 0.4)' },
];

export const getPresetColorCss = (colorKey: string): string | null => {
	const color = PRESET_COLORS.find(c => c.key === colorKey);
	return color ? color.css : null;
};

export interface NotePinInfo {
	pinned: boolean;
	pinTime: number;
	color: string | null;
}

export const notePinColorFromUserData = (userData: UserData): NotePinInfo => {
	const namespace = userData?.[NOTE_PIN_COLOR_NAMESPACE] ?? {};
	const pinnedEntry = namespace[PINNED_KEY];
	const colorEntry = namespace[COLOR_KEY];

	return {
		pinned: !!(pinnedEntry && !pinnedEntry.d && pinnedEntry.v),
		pinTime: Number(pinnedEntry && !pinnedEntry.d ? pinnedEntry.t : 0),
		color: colorEntry && !colorEntry.d ? (colorEntry.v as string) : null,
	};
};

export const notePinColorFromUserDataString = (userData: string): NotePinInfo => {
	if (!userData) return { pinned: false, pinTime: 0, color: null };

	let parsed: UserData;
	try {
		parsed = JSON.parse(userData);
	} catch (error) {
		return { pinned: false, pinTime: 0, color: null };
	}

	return notePinColorFromUserData(parsed);
};

export const setNotePinned = async (noteId: string, pinned: boolean): Promise<void> => {
	if (pinned) {
		await setItemUserData(ModelType.Note, noteId, NOTE_PIN_COLOR_NAMESPACE, PINNED_KEY, true);
	} else {
		await deleteItemUserData(ModelType.Note, noteId, NOTE_PIN_COLOR_NAMESPACE, PINNED_KEY);
	}
};

export const setNoteColor = async (noteId: string, colorKey: string | null): Promise<void> => {
	if (colorKey) {
		await setItemUserData(ModelType.Note, noteId, NOTE_PIN_COLOR_NAMESPACE, COLOR_KEY, colorKey);
	} else {
		await deleteItemUserData(ModelType.Note, noteId, NOTE_PIN_COLOR_NAMESPACE, COLOR_KEY);
	}
};