import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

const MAX_LENGTH = 340000;

/**
 * Bild wählen, quadratisch zuschneiden (Systemdialog) und wie in der PWA als
 * 192 × 192-JPEG speichern. Gibt null zurück, wenn abgebrochen wurde.
 */
export async function pickAndSaveAvatar(userId: string): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (result.canceled || !result.assets[0]) return null;

  const rendered = await ImageManipulator.manipulate(result.assets[0].uri).resize({ width: 192, height: 192 }).renderAsync();
  let dataUrl = '';
  for (const compress of [0.76, 0.64, 0.52, 0.4]) {
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    dataUrl = `data:image/jpeg;base64,${saved.base64}`;
    if (dataUrl.length <= MAX_LENGTH) break;
  }
  if (dataUrl.length > MAX_LENGTH) throw new Error('Das Bild ließ sich nicht klein genug speichern.');

  const { error } = await supabase.from('profiles').update({ avatar: dataUrl }).eq('id', userId);
  if (error) throw new Error(error.message);
  return dataUrl;
}
