import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.4.1:3',
  releaseNotes: {
    en_US: `Immich can show the photos on a StartOS shared volume. Give Immich access to a volume in StartOS, then add it as a library with Manage External Libraries. With read/write access, changes to a photo's details last, and permanently deleting a photo in Immich deletes the file from the volume.`,
    es_ES: `Immich puede mostrar las fotos de un volumen compartido de StartOS. Dé acceso a Immich a un volumen en StartOS y añádalo como biblioteca con Gestionar bibliotecas externas. Con acceso de lectura y escritura, los cambios en los detalles de una foto se conservan, y eliminar definitivamente una foto en Immich elimina el archivo del volumen.`,
    de_DE: `Immich kann die Fotos auf einem geteilten StartOS-Volume anzeigen. Geben Sie Immich in StartOS Zugriff auf ein Volume und fügen Sie es mit Externe Bibliotheken verwalten als Bibliothek hinzu. Mit Lese- und Schreibzugriff bleiben Änderungen an den Details eines Fotos erhalten, und das endgültige Löschen eines Fotos in Immich löscht die Datei vom Volume.`,
    pl_PL: `Immich może pokazywać zdjęcia z woluminu współdzielonego StartOS. Przyznaj Immich dostęp do woluminu w StartOS, a następnie dodaj go jako bibliotekę w Zarządzaj bibliotekami zewnętrznymi. Przy dostępie do odczytu i zapisu zmiany szczegółów zdjęcia są zachowywane, a trwałe usunięcie zdjęcia w Immich usuwa plik z woluminu.`,
    fr_FR: `Immich peut afficher les photos d'un volume partagé StartOS. Donnez à Immich l'accès à un volume dans StartOS, puis ajoutez-le comme bibliothèque avec Gérer les bibliothèques externes. Avec un accès en lecture-écriture, les modifications des détails d'une photo sont conservées, et supprimer définitivement une photo dans Immich supprime le fichier du volume.`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
