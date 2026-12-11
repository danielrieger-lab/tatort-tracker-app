import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

import { supabase } from '@/lib/supabase';

const MAX_LENGTH = 340000;
/** Längste Kante des Ausgangsbilds: groß genug, um auf die Iris zu zoomen */
const MAX_SOURCE_EDGE = 3000;
const AVATAR_SIZE = 192;

export type AvatarSource = 'camera' | 'library';
export type SourceImage = { uri: string; width: number; height: number };
export type CropRect = { originX: number; originY: number; width: number; height: number };

/** Fragt, ob ein neues Foto aufgenommen oder eins aus der Mediathek gewählt werden soll. */
export function chooseAvatarSource(): Promise<AvatarSource | null> {
  return new Promise((resolve) => {
    Alert.alert(
      'Profilbild',
      'Am besten eine Nahaufnahme deines Auges – im nächsten Schritt richtest du die Iris aus.',
      [
        { text: 'Foto aufnehmen', onPress: () => resolve('camera') },
        { text: 'Aus Mediathek wählen', onPress: () => resolve('library') },
        { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) }
    );
  });
}

/** Foto aufnehmen bzw. wählen; liefert das Bild richtig gedreht und auf eine handliche Größe gebracht. */
export async function loadAvatarImage(source: AvatarSource): Promise<SourceImage | null> {
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Kein Zugriff auf die Kamera. Du kannst ihn in den Einstellungen erlauben.');
    }
    result = await ImagePicker.launchCameraAsync({
      mediaTypes: 'images',
      cameraType: ImagePicker.CameraType.front,
      quality: 1,
    });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
  }
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;

  // Neu rendern: berücksichtigt die Ausrichtung aus den Fotodaten und verkleinert sehr große Bilder.
  let context = ImageManipulator.manipulate(asset.uri);
  const longest = Math.max(asset.width, asset.height);
  if (longest > MAX_SOURCE_EDGE) {
    context = asset.width >= asset.height ? context.resize({ width: MAX_SOURCE_EDGE }) : context.resize({ height: MAX_SOURCE_EDGE });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/** Schneidet den gewählten Kreis aus, speichert ihn wie in der PWA als 192 × 192-JPEG und gibt die Daten-URL zurück. */
export async function saveAvatarCrop(userId: string, image: SourceImage, crop: CropRect): Promise<string> {
  const rendered = await ImageManipulator.manipulate(image.uri)
    .crop(crop)
    .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE })
    .renderAsync();
  let dataUrl = '';
  for (const compress of [0.8, 0.68, 0.56, 0.44]) {
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    dataUrl = `data:image/jpeg;base64,${saved.base64}`;
    if (dataUrl.length <= MAX_LENGTH) break;
  }
  if (dataUrl.length > MAX_LENGTH) throw new Error('Das Bild ließ sich nicht klein genug speichern.');

  const { error } = await supabase.from('profiles').update({ avatar: dataUrl }).eq('id', userId);
  if (error) throw new Error(error.message);
  return dataUrl;
}
