Base d'exercices pour la partie "Questions de cours"
=====================

**L3 Informatique - Systèmes d'exploitation**

Tous les exercices ci-dessous, extraits ou inspirés des sujets de TP,
sont à réaliser en utilisant exclusivement les appels système vus en
cours (et non des surcouches de haut-niveau).

#### TP nº2 Exercice 3 : effet de quelques modes d'ouverture

Variantes de : 

Écrire un programme `foo` tel que `foo "bla bla bla" tutu` se comporte
comme `echo "bla bla bla" > tutu` lorsque l'option `noclobber` du shell
est activée  (`set -o noclobber` en bash) pour protéger les fichiers
existants d'un écrasement intempestif.

#### TP nº2 Exercice 6 : copycat

Écrire un programme `my-cat` **efficace** qui se comporte comme `cat`
(sans option), c'est-à-dire recopie sur la sortie standard ce qu'il lit
sur l'entrée standard (ou dans un fichier si un paramètre est fourni).
Une fois la lecture terminée, le programme doit terminer. En cas
d'erreur, le programme doit terminer avec le code d'erreur 1.

#### TP nº3 Exercice 1 : `my-wc`

Écrire un programme `my-wc` **efficace** qui se comporte comme `wc
-cl`, c'est-à-dire affiche le nombre de caractères et de lignes lus sur
son entrée standard (ou dans un fichier si un paramètre est fourni).  Une
fois la lecture terminée, le programme doit terminer. En cas d'erreur, le
programme doit terminer avec le code d'erreur 1.

#### TP nº3 Exercice 2 : `my-tr`

Écrire un programme `my-tr` **efficace** qui se comporte comme une
version simplifiée de la commande `tr`, c'est-à-dire recopie l'entrée
standard sur la sortie standard et :
- sans option, `my-tr car1 car2` remplace chaque occurrence du caractère
  `car1` par le caractère `car2`;
- avec l'option -d, `my-tr -d car1` supprime chaque occurrence du
  caractère `car1`.

#### TP nº3 Exercice 3 :  `my-sed`

Écrire un programme `my-sed` qui se comporte comme la commande
précédente, mais en modifiant un fichier dont la référence est passée en
paramètre -- comme la version en place de `sed` -- c'est-à-dire qu'elle
puisse remplacer ou supprimer directement dans un fichier toutes les
occurrences d'un caractère.

#### (Analogues de) TP nº5 Exercice 3 : contrôler la généalogie

Écrire un programme permettant d'observer une généalogie de processus
précise, par exemple :

```
a.out(90071)───a.out(90072)───a.out(90073)─── [...] ───a.out(90079)
```

```
a.out(90085)─┬─a.out(90086)
             ├─a.out(90087)
             ├─a.out(90088)
             └─a.out(90089)
```

```
a.out(90101)─┬─a.out(90102)─┬─a.out(90105)
             │              └─a.out(90106)
             ├─a.out(90103)
             └─a.out(90104)
```

```
a.out(90121)─┬─a.out(90122)───a.out(90125)───a.out(90129)
             ├─a.out(90123)───a.out(90127)───a.out(90128)
             └─a.out(90124)───a.out(90126)
```

...

#### TP nº5 Exercice 7

1. Écrire un programme `execute` qui prend en argument une commande et
   ses éventuels arguments, l'exécute puis affiche "OK" si tout s'est
   bien passé, et "KO" s'il y a eu un problème.

2. Simuler la commande `sleep 5 ; ps u`, c'est-à-dire écrire un programe
   qui exécute d'abord la commande `sleep 5` puis, une fois celle-ci
   terminée, la commande `ps u`.

3. Simuler la commande `ls fic &> /dev/null && echo "OK"`, c'est-à-dire
   écrire un programe qui prend en paramètre un nom de fichier `fic`,
   exécute d'abord la commande `ls fic` en redirigeant toutes les sorties
   sur `/dev/null`, puis, seulement si elle s'est bien passée, la
   commande `echo "OK"`.

#### TP nº6 Exercice 1 : redirections 
  
Écrire un programme `my-cp` tel que `my-cp fic1 fic2` copie `fic1` dans
`fic2` en redirigeant son entrée et sa sortie standard et en exécutant
la commande `cat`, c'est-à-dire en simulant l'exécution de `cat < fic1 >|
fic2`.

#### TP nº6 Exercice 2 : épinards
  
Écrire un programme qui crée deux processus, un père et son fils. Le père
affiche d'abord (une seule fois) le message `Mange tes épinards!`, auquel
le fils répond obstinément `Non!` un nombre aléatoire de fois, avant
de finir par céder et d'afficher `Oui pôpa...` et de terminer (son
assiette). Le père affiche alors `C'est bien, Popeye! Tu seras fort comme
papa.` puis termine lui aussi.

#### TP nº6 Exercice 4 : à table!

Écrire un programme qui crée deux processus, un père et son fils. Toutes
les secondes, le père ~~appelle son fils~~ affiche le message `À table!`,
tandis que le fils fait obstinément la sourde oreille. Au bout d'un
certain temps (aléatoire), le fils cède, affiche `Oui, voilà, c'est bon
quoi!` (et termine). Le père lâche alors un `C'est pas trop tôt, tu n'es
pas à l'auberge ici!`, avant de terminer à son tour.

#### TP nº6 Exercice 5 : devinette

Écrire un programme qui crée 10 processus, un père et ses fils. Chacun
tire (indépendamment) une valeur aléatoire entre 0 et 255. Le père garde
la sienne secrète, tandis que les fils terminent en retournant leur
tirage. Le père collecte les tirages de ses fils, puis annonce le
vainqueur : le PID du fils qui a tiré la valeur la  plus proche de sa
valeur secrète.

#### TP nº6 Exercice 6 : (tous) à table!

Reprendre l'exercice 4, avec cette fois une plus grande fratrie : le père
appelle tous ses enfants à table, et répète son appel aussi longtemps que
nécessaire. Il accueille chaque enfant d'un `Ah, voici PID! Les autres, à
table!` (avec le PID adapté). Lorsqu'il n'en manque plus qu'un, il change
son message en `Ah, voici PID1. PID2, à table, on n'attend plus que toi!`
(avec les PID adaptés).

#### TP nº7 Exercice 2 : tubes et communication simple

Écrire un programme qui crée deux processus, un père et son fils, qui
communiqueront via un tube anonyme.

Après la duplication, le père doit tirer un entier au hasard entre 0 et
1000, l'afficher sur la sortie standard puis le transmettre à son fils
via le tube anonyme sous la forme d'un `int`.  Le fils doit alors
afficher le nombre choisi par son père.

Faire en sorte que le shell ne reprenne pas la main avant que les
deux processus aient terminé.

#### TP nº7 Exercice 4 : tubes et redirection

Variantes de :

Écrire un programme qui simule la commande `yes | head`.

#### (Analogue de) TP nº7 Exercice 5 : tubes et synchronisation

Écrire un programme qui crée deux processus, un père et son fils, et
produit de manière déterministe l'affichage `pif PAF pif PAF`, où les
`pif` sont écrits par le fils et les `PAF` par le père, avec une pause 
de plusieurs secondes entre le premier `pif` et la suite.`

