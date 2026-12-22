import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '4.0.1:0',
  releaseNotes: {
    en_US: `Updated Immich to 4.0.1, a bugfix release.

- More accurate colours in thumbnails and previews of photos with an embedded colour profile
- Images larger than 8192×8192 pixels can now be saved as JPEG
- External library files that come back online are picked up again
- Upgrading plugins to a new version now works

[Full release notes](https://github.com/immich-app/immich/releases/tag/v4.0.1)`,
    es_ES: `Immich actualizado a 4.0.1, una versión de corrección de errores.

- Colores más fieles en miniaturas y vistas previas de fotos con un perfil de color incrustado
- Las imágenes de más de 8192×8192 píxeles ya pueden guardarse como JPEG
- Los archivos de bibliotecas externas que vuelven a estar disponibles se detectan de nuevo
- Ya funciona la actualización de complementos a una nueva versión

[Notas completas de la versión](https://github.com/immich-app/immich/releases/tag/v4.0.1)`,
    de_DE: `Immich auf 4.0.1 aktualisiert, ein Fehlerbehebungs-Release.

- Genauere Farben in Miniaturansichten und Vorschauen von Fotos mit eingebettetem Farbprofil
- Bilder mit mehr als 8192×8192 Pixeln lassen sich jetzt als JPEG speichern
- Dateien externer Bibliotheken, die wieder verfügbar sind, werden wieder erkannt
- Das Aktualisieren von Plugins auf eine neue Version funktioniert jetzt

[Vollständige Versionshinweise](https://github.com/immich-app/immich/releases/tag/v4.0.1)`,
    pl_PL: `Zaktualizowano Immich do wersji 4.0.1 z poprawkami błędów.

- Wierniejsze kolory miniatur i podglądów zdjęć z osadzonym profilem kolorów
- Obrazy większe niż 8192×8192 pikseli można teraz zapisać jako JPEG
- Pliki bibliotek zewnętrznych, które ponownie stają się dostępne, są znowu wykrywane
- Aktualizacja wtyczek do nowej wersji teraz działa

[Pełne informacje o wydaniu](https://github.com/immich-app/immich/releases/tag/v4.0.1)`,
    fr_FR: `Immich mis à jour vers la version 4.0.1, une version corrective.

- Couleurs plus fidèles dans les miniatures et aperçus des photos dotées d'un profil colorimétrique intégré
- Les images de plus de 8192×8192 pixels peuvent désormais être enregistrées en JPEG
- Les fichiers des bibliothèques externes redevenus disponibles sont de nouveau détectés
- La mise à jour des extensions vers une nouvelle version fonctionne désormais

[Notes de version complètes](https://github.com/immich-app/immich/releases/tag/v4.0.1)`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
