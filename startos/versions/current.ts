import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.4.1:4',
  releaseNotes: {
    en_US: `Backups are smaller: they no longer include thumbnails and transcoded videos, which Immich rebuilds from your photos and videos. After a restore, Immich regenerates them on its own once it starts; until it finishes, some thumbnails are missing and some videos may not play.`,
    es_ES: `Las copias de seguridad son más pequeñas: ya no incluyen las miniaturas ni los vídeos transcodificados, que Immich reconstruye a partir de sus fotos y vídeos. Tras una restauración, Immich los regenera por su cuenta al arrancar; hasta que termine, faltarán algunas miniaturas y es posible que algunos vídeos no se reproduzcan.`,
    de_DE: `Backups sind kleiner: Sie enthalten keine Vorschaubilder und transkodierten Videos mehr, da Immich diese aus Ihren Fotos und Videos neu erzeugt. Nach einer Wiederherstellung erzeugt Immich sie beim Start selbstständig neu; bis dahin fehlen einige Vorschaubilder und manche Videos lassen sich eventuell nicht abspielen.`,
    pl_PL: `Kopie zapasowe są mniejsze: nie zawierają już miniatur ani transkodowanych filmów, które Immich odtwarza z Twoich zdjęć i filmów. Po przywróceniu Immich sam generuje je ponownie po uruchomieniu; do tego czasu brakuje części miniatur, a niektóre filmy mogą się nie odtwarzać.`,
    fr_FR: `Les sauvegardes sont plus petites : elles n'incluent plus les miniatures ni les vidéos transcodées, qu'Immich reconstruit à partir de vos photos et vidéos. Après une restauration, Immich les régénère de lui-même au démarrage ; en attendant, certaines miniatures manquent et certaines vidéos peuvent ne pas se lire.`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
