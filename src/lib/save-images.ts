import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

const fileUri = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);

/** Ab Android 11 darf eine App eigene Bilder ohne Nachfrage in der Galerie ablegen. */
const needsPermission = Platform.OS !== 'android' || Number(Platform.Version) < 30;

/** Fragt (nur zum Hinzufügen) nach Zugriff auf die Fotos; false, wenn er abgelehnt wurde. */
export async function canSaveImages() {
  return needsPermission ? (await requestPermissionsAsync(true)).granted : true;
}

export async function saveImage(path: string) {
  await Asset.create(fileUri(path));
}

/** Öffnet das Teilen-Menü des Systems für ein Bild. */
export async function shareImage(path: string, title: string) {
  await Sharing.shareAsync(fileUri(path), { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
}
