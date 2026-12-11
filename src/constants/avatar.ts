// Maße des Profil-Radars und der Iris-Maske, angelehnt an den Tatort-Vorspann (210 : 130 : 60).
// Im Tatort-Vorspann umschließen drei Kreise das Auge; der kleinste liegt genau um die Iris.
export const RING_OUTER = 210;
export const RING_INNER = 130;
/** Kleinster Kreis um die Iris */
export const RING_IRIS = 60;
/** Sichtbarer Bilddurchmesser im inneren Kreis (abzüglich des 3-px-Rahmens) */
export const AVATAR_IMAGE = RING_INNER - 6;
/** Anteil der Iris am Profilbild – die Maske nutzt denselben Anteil */
export const IRIS_RATIO = RING_IRIS / AVATAR_IMAGE;

/** Mitgliedsnummer wie auf der Karte: "T" + vier Stellen */
export function formatMemberNumber(number: number | null | undefined) {
  return number == null ? null : `T${String(number).padStart(4, '0')}`;
}
