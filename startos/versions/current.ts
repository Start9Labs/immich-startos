import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.4.3:1',
  releaseNotes: {
    en_US:
      'A service asking for access to an Immich account can now show the Approve Access task on its own page and open it with the account it names already selected.',
    es_ES:
      'Un servicio que solicita acceso a una cuenta de Immich ahora puede mostrar la tarea «Aprobar acceso» en su propia página y abrirla con la cuenta que indica ya seleccionada.',
    de_DE:
      'Ein Dienst, der Zugriff auf ein Immich-Konto anfragt, kann die Aufgabe „Zugriff genehmigen“ jetzt auf seiner eigenen Seite anzeigen und sie mit dem von ihm genannten Konto als Auswahl öffnen.',
    pl_PL:
      'Usługa prosząca o dostęp do konta Immich może teraz pokazać zadanie „Zatwierdź dostęp” na własnej stronie i otworzyć je z już wybranym kontem, które wskazała.',
    fr_FR:
      "Un service qui demande l'accès à un compte Immich peut désormais afficher la tâche « Approuver l'accès » sur sa propre page et l'ouvrir avec le compte qu'il indique déjà sélectionné.",
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
