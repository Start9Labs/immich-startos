import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.4.1:4',
  releaseNotes: {
    en_US: `Backups are smaller: they no longer include thumbnails and transcoded videos. After a restore, follow the service instructions to rebuild them in Immich.`,
    es_ES: `Las copias de seguridad son más pequeñas: ya no incluyen las miniaturas ni los vídeos transcodificados. Tras una restauración, siga las instrucciones del servicio para regenerarlos en Immich.`,
    de_DE: `Backups sind kleiner: Sie enthalten keine Vorschaubilder und transkodierten Videos mehr. Folgen Sie nach einer Wiederherstellung der Anleitung des Dienstes, um sie in Immich neu zu erzeugen.`,
    pl_PL: `Kopie zapasowe są mniejsze: nie zawierają już miniatur ani transkodowanych filmów. Po przywróceniu postępuj zgodnie z instrukcją usługi, aby wygenerować je ponownie w Immich.`,
    fr_FR: `Les sauvegardes sont plus petites : elles n'incluent plus les miniatures ni les vidéos transcodées. Après une restauration, suivez les instructions du service pour les régénérer dans Immich.`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
