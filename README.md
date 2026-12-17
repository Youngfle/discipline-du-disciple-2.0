# Discipline du disciple

Application personnelle de discipline spirituelle : programme mensuel, validation quotidienne,
rappels, suivi des âmes, journal et bilans honnêtes. Tout reste sur l'appareil (hors ligne).

## Utiliser tout de suite (sans APK)
Hébergez le dossier `www/` (n'importe quel hébergement statique en HTTPS), ouvrez-le dans Chrome
sur Android, puis menu ⋮ → « Installer l'application ».
Limite : dans un navigateur les rappels ne sonnent que si l'application est ouverte.

## Obtenir l'APK (rappels fiables en arrière-plan)
1. Mettez ce dossier dans un dépôt GitHub.
2. Onglet *Actions* → « Construire l'APK Android » → *Run workflow*.
3. Téléchargez l'artefact `discipline-du-disciple-apk`, installez `app-debug.apk` sur le téléphone
   (autoriser les sources inconnues).
Le workflow n'a pas encore été exécuté : un ajustement peut être nécessaire au premier essai.

## Sauvegarde
Paramètres → Exporter / Restaurer (fichier JSON).

## Reprendre ses données d'une ancienne version
Les anciennes versions de l'APK n'avaient pas la même signature : elles ne peuvent pas être mises à jour par-dessus.
Cette version a un identifiant différent (`org.disciple.discipline.app`) : elle s'installe **à côté** de l'ancienne.
1. Dans l'ANCIENNE application : Paramètres → Exporter → Copier (ou Partager) et envoyez-vous le texte (WhatsApp « Moi-même », e-mail, notes).
2. Dans la NOUVELLE : Paramètres → Restaurer → coller le texte → Restaurer.
3. Vérifiez vos données, puis désinstallez l'ancienne.
Les versions suivantes utilisent une signature fixe (`release/debug.keystore`) : elles se mettent à jour par-dessus en gardant les données.
