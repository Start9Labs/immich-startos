import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '4.0.0:0',
  releaseNotes: {
    en_US: `Updated Immich to 4.0.0.

**Before updating**

- Update the Immich mobile app first: Immich 4.0.0 no longer accepts connections from v2 mobile apps.
- Replace extended glob patterns (extglobs) in external library exclusions before updating. The new scanner can import files those patterns used to exclude.

**Features**

- Sign in with a passkey, set up under User Settings → Passkeys
- Notifications through Apprise (Signal, ntfy, Telegram and many more), alongside email
- HDR previews for HDR photos and camera RAW files when the preview format is JPEG or JPEG XL
- Add and remove tags on many photos at once in the web app
- Pin albums to the top of the album list
- Much faster external library scans
- A service asking for access to an Immich account can now show the Approve Access task on its own page and open it with the account it names already selected

**Changes**

- New shared links no longer allow uploads unless you turn it on
- Immich can no longer be embedded in a page on another site, and custom map styles hosted elsewhere are blocked

[Full release notes](https://github.com/immich-app/immich/releases/tag/v4.0.0)`,
    es_ES: `Immich actualizado a 4.0.0.

**Antes de actualizar**

- Actualice primero la aplicación móvil de Immich: Immich 4.0.0 ya no acepta conexiones de las aplicaciones móviles v2.
- Sustituya los patrones glob extendidos (extglobs) de las exclusiones de bibliotecas externas antes de actualizar. El nuevo escáner puede importar archivos que antes quedaban excluidos por esos patrones.

**Novedades**

- Inicio de sesión con una llave de acceso (passkey), configurable en Ajustes de usuario → Llaves de acceso
- Notificaciones a través de Apprise (Signal, ntfy, Telegram y muchos más), además del correo electrónico
- Vistas previas HDR para fotos HDR y archivos RAW de cámara cuando el formato de vista previa es JPEG o JPEG XL
- Añadir y quitar etiquetas en muchas fotos a la vez en la aplicación web
- Fijar álbumes al principio de la lista de álbumes
- Escaneos de bibliotecas externas mucho más rápidos
- Un servicio que solicita acceso a una cuenta de Immich ahora puede mostrar la tarea «Aprobar acceso» en su propia página y abrirla con la cuenta que indica ya seleccionada

**Cambios**

- Los nuevos enlaces compartidos ya no permiten subir archivos salvo que lo active
- Immich ya no puede incrustarse en una página de otro sitio, y se bloquean los estilos de mapa personalizados alojados en otros servidores

[Notas completas de la versión](https://github.com/immich-app/immich/releases/tag/v4.0.0)`,
    de_DE: `Immich auf 4.0.0 aktualisiert.

**Vor dem Update**

- Aktualisieren Sie zuerst die Immich-Mobil-App: Immich 4.0.0 nimmt keine Verbindungen von v2-Mobil-Apps mehr an.
- Ersetzen Sie vor dem Update erweiterte Glob-Muster (Extglobs) in den Ausschlüssen externer Bibliotheken. Der neue Scanner kann Dateien importieren, die diese Muster zuvor ausgeschlossen haben.

**Neuerungen**

- Anmeldung mit einem Passkey, einzurichten unter Benutzereinstellungen → Passkeys
- Benachrichtigungen über Apprise (Signal, ntfy, Telegram und viele mehr) zusätzlich zu E-Mail
- HDR-Vorschauen für HDR-Fotos und Kamera-RAW-Dateien, wenn das Vorschauformat JPEG oder JPEG XL ist
- Tags in der Web-App für viele Fotos gleichzeitig hinzufügen und entfernen
- Alben oben in der Albenliste anheften
- Deutlich schnellere Scans externer Bibliotheken
- Ein Dienst, der Zugriff auf ein Immich-Konto anfragt, kann die Aufgabe „Zugriff genehmigen“ jetzt auf seiner eigenen Seite anzeigen und sie mit dem von ihm genannten Konto als Auswahl öffnen

**Änderungen**

- Neue geteilte Links erlauben keine Uploads mehr, sofern Sie es nicht einschalten
- Immich lässt sich nicht mehr in eine Seite einer anderen Website einbetten, und anderswo gehostete benutzerdefinierte Kartenstile werden blockiert

[Vollständige Versionshinweise](https://github.com/immich-app/immich/releases/tag/v4.0.0)`,
    pl_PL: `Zaktualizowano Immich do wersji 4.0.0.

**Przed aktualizacją**

- Najpierw zaktualizuj aplikację mobilną Immich: Immich 4.0.0 nie przyjmuje już połączeń z aplikacji mobilnych w wersji v2.
- Przed aktualizacją zastąp rozszerzone wzorce glob (extglob) w wykluczeniach bibliotek zewnętrznych. Nowy skaner może zaimportować pliki, które te wzorce wcześniej wykluczały.

**Nowości**

- Logowanie kluczem dostępu (passkey), konfigurowanym w Ustawieniach użytkownika → Klucze dostępu
- Powiadomienia przez Apprise (Signal, ntfy, Telegram i wiele innych) obok e-maili
- Podglądy HDR dla zdjęć HDR i plików RAW z aparatu, gdy formatem podglądu jest JPEG lub JPEG XL
- Dodawanie i usuwanie tagów na wielu zdjęciach naraz w aplikacji webowej
- Przypinanie albumów na początku listy albumów
- Znacznie szybsze skanowanie bibliotek zewnętrznych
- Usługa prosząca o dostęp do konta Immich może teraz pokazać zadanie „Zatwierdź dostęp” na własnej stronie i otworzyć je z już wybranym kontem, które wskazała

**Zmiany**

- Nowe linki udostępniania nie pozwalają już na przesyłanie plików, chyba że to włączysz
- Immich nie może już być osadzony na stronie innej witryny, a niestandardowe style map hostowane gdzie indziej są blokowane

[Pełne informacje o wydaniu](https://github.com/immich-app/immich/releases/tag/v4.0.0)`,
    fr_FR: `Immich mis à jour vers la version 4.0.0.

**Avant la mise à jour**

- Mettez d'abord à jour l'application mobile Immich : Immich 4.0.0 n'accepte plus les connexions des applications mobiles v2.
- Remplacez les motifs glob étendus (extglobs) dans les exclusions des bibliothèques externes avant la mise à jour. Le nouveau moteur d'analyse peut importer des fichiers que ces motifs excluaient auparavant.

**Nouveautés**

- Connexion avec une clé d'accès (passkey), à configurer dans Paramètres utilisateur → Clés d'accès
- Notifications via Apprise (Signal, ntfy, Telegram et bien d'autres), en plus de l'e-mail
- Aperçus HDR pour les photos HDR et les fichiers RAW d'appareil photo lorsque le format d'aperçu est JPEG ou JPEG XL
- Ajout et suppression d'étiquettes sur de nombreuses photos à la fois dans l'application web
- Épinglage des albums en haut de la liste des albums
- Analyse des bibliothèques externes beaucoup plus rapide
- Un service qui demande l'accès à un compte Immich peut désormais afficher la tâche « Approuver l'accès » sur sa propre page et l'ouvrir avec le compte qu'il indique déjà sélectionné

**Changements**

- Les nouveaux liens partagés n'autorisent plus l'envoi de fichiers, sauf si vous l'activez
- Immich ne peut plus être intégré dans une page d'un autre site, et les styles de carte personnalisés hébergés ailleurs sont bloqués

[Notes de version complètes](https://github.com/immich-app/immich/releases/tag/v4.0.0)`,
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
