import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.4.3:0',
  releaseNotes: {
    en_US: `Updated Immich to 3.4.3. Fixes a critical vulnerability that let an uploaded file run code on the server, plus several web and hardware-transcoding fixes. Update promptly. Full notes: https://github.com/immich-app/immich/releases/tag/v3.4.3 and https://github.com/immich-app/immich/releases/tag/v3.4.2`,
    es_ES: `Immich actualizado a 3.4.3. Corrige una vulnerabilidad crítica que permitía que un archivo subido ejecutara código en el servidor, además de varias correcciones web y de transcodificación por hardware. Actualice cuanto antes. Notas completas: https://github.com/immich-app/immich/releases/tag/v3.4.3 y https://github.com/immich-app/immich/releases/tag/v3.4.2`,
    de_DE: `Immich auf 3.4.3 aktualisiert. Behebt eine kritische Sicherheitslücke, durch die eine hochgeladene Datei Code auf dem Server ausführen konnte, sowie mehrere Fehler in der Weboberfläche und bei der Hardware-Transkodierung. Bitte zeitnah aktualisieren. Vollständige Hinweise: https://github.com/immich-app/immich/releases/tag/v3.4.3 und https://github.com/immich-app/immich/releases/tag/v3.4.2`,
    pl_PL: `Zaktualizowano Immich do 3.4.3. Naprawia krytyczną lukę, która pozwalała przesłanemu plikowi uruchomić kod na serwerze, a także kilka błędów interfejsu WWW i sprzętowej transkodacji. Zaktualizuj jak najszybciej. Pełne informacje: https://github.com/immich-app/immich/releases/tag/v3.4.3 oraz https://github.com/immich-app/immich/releases/tag/v3.4.2`,
    fr_FR: `Immich mis à jour vers 3.4.3. Corrige une vulnérabilité critique qui permettait à un fichier téléversé d'exécuter du code sur le serveur, ainsi que plusieurs problèmes de l'interface web et du transcodage matériel. Mettez à jour rapidement. Notes complètes : https://github.com/immich-app/immich/releases/tag/v3.4.3 et https://github.com/immich-app/immich/releases/tag/v3.4.2`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
