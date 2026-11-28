import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseLastUser, type LastUser } from './session-state';

const KEY = 'treinos:last-user';

export async function loadLastUser(): Promise<LastUser | null> {
  try {
    return parseLastUser(await AsyncStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export async function saveLastUser(user: LastUser): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(user));
}

export async function clearLastUser(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
