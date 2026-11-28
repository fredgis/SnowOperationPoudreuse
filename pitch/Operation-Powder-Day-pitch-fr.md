# Operation Powder Day, le mini pitch

*English version: [Operation-Powder-Day-pitch-en.md](Operation-Powder-Day-pitch-en.md) · PDF à partager : [Operation-Powder-Day-pitch-fr.pdf](Operation-Powder-Day-pitch-fr.pdf)*

## En 30 secondes

Val Poudreuse est une station de ski qui n'existe pas. Son équipe commerciale travaille dans Snowflake, son équipe d'exploitation dans Microsoft Fabric. D'habitude, à ce stade, on construit des pipelines pour recopier les données d'un côté à l'autre. Ici il n'y en a aucun : les deux plateformes lisent et écrivent la même copie des données, dans OneLake. On le montre en quatre actes et une dizaine de minutes, en direct, sur de vrais comptes.

## L'histoire

Val Poudreuse vend des forfaits : 157 000 ventes sur la saison, 33 M€ de chiffre d'affaires, 20 000 clients. Tout ça vit dans Snowflake, avec les promotions et les avis des skieurs. Sur la montagne, chaque passage aux portiques des remontées est enregistré, plus de 720 000 sur la saison, avec le temps d'attente et la météo du jour. Ça, c'est Fabric, qui produit aussi les rapports Power BI.

La question de la démo est simple : comment ces deux équipes travaillent-elles sur les données de l'autre sans les recopier ? La réponse tient en deux formats ouverts, Iceberg et Delta, posés sur les mêmes fichiers dans OneLake.

## Acte 1 · Snowflake écrit, Fabric lit

<img src="../docs/pitch/act-1.jpg" alt="Snowflake écrit des tables Iceberg dans OneLake, Fabric les lit sur place" width="720">

> « Snowflake écrit ses tables, et elles sont déjà dans Fabric. »

Les tables commerciales sont des tables Iceberg gérées par Snowflake, mais leurs fichiers sont stockés dans OneLake, dans un item Fabric appelé STATION. C'est un item « Snowflake database » : un emplacement OneLake où seul Snowflake écrit, et où OneLake ajoute un journal Delta virtuel à côté des fichiers Iceberg pour que Fabric puisse les lire. Dans Fabric, on affiche la table des ventes, puis on l'interroge en T-SQL. On retrouve exactement les mêmes lignes des deux côtés, et personne n'a exporté quoi que ce soit.

## Acte 2 · Fabric écrit, Snowflake lit

<img src="../docs/pitch/act-2.jpg" alt="Moins de 5 secondes entre une écriture Spark dans Fabric et une requête Snowflake" width="720">

> « Et dans l'autre sens, ça marche aussi ? »

Un notebook Spark ajoute 500 passages aux remontées, horodatés à l'instant, dans une table Delta du lakehouse. OneLake publie des métadonnées Iceberg pour cette table, et Snowflake la lit via le catalogue Iceberg REST de OneLake : moins de 5 secondes plus tard, les nouveaux passages sont dans le compte de Snowflake. Une seule requête croise ensuite les remontées de Fabric avec les clients de Snowflake : les familles attendent 14 minutes au Glacier Gondola. Le même genre de jointure montre qu'un jour de neige rapporte environ deux fois plus qu'un jour de tempête.

## Acte 3 · L'IA des deux côtés

<img src="../docs/pitch/act-3.jpg" alt="Un avis noté par Cortex AI dans Snowflake, puis la réponse de l'agent de données Fabric" width="720">

> « 400 avis de skieurs, et personne n'a le temps de les lire. »

Cortex AI les lit dans Snowflake et donne à chaque avis un sentiment et un sujet, en une vingtaine de secondes. Les scores atterrissent dans REVIEW_INSIGHTS, une table Iceberg de plus dans l'item Snowflake database : OneLake lui ajoute sa vue Delta comme aux autres, et le rapport Power BI comme l'agent de données Fabric s'en servent tout de suite. On demande à l'agent quelles remontées cumulent attente et mauvais avis. Il répond le Glacier et le Panorama : 14 minutes d'attente et presque un avis sur deux négatif. Au passage, les 44 avis qui parlent de pannes sont tous négatifs.

## Acte 4 · Une promo en direct dans Power BI

<img src="../docs/pitch/act-4.jpg" alt="Le rapport Power BI avant et après l'insertion d'une promotion dans Snowflake" width="720">

> « On lance une promo dans Snowflake, et on regarde le rapport. »

Le rapport affiche la dernière promotion de la saison. On insère dans Snowflake « Powder happy hour, -20 % » et 300 ventes. L'insertion crée un nouveau snapshot Iceberg, OneLake met à jour le journal Delta virtuel, et le modèle Power BI en Direct Lake se recale tout seul sur la nouvelle version : il n'y a ni import ni rafraîchissement de dataset à attendre. Entre 15 et 70 secondes plus tard (une vingtaine lors de l'enregistrement), la carte du rapport change.

## Pour finir

Chaque équipe a gardé son outil, et aucune donnée n'a été recopiée d'une plateforme à l'autre pendant la démo. La station est inventée, mais les comptes Snowflake et Fabric sont réels, comme tous les chiffres affichés.

La démo complète en vidéo est en tête du [README](../README.md).
