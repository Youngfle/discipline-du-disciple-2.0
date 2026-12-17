'use strict';
/* Versets — Louis Segond (1910), domaine public. Vérifiez toujours dans votre Bible. */
const VERSES = {
  general: {
    title: 'Discipline du disciple', coach: 'La discipline n’est pas une prison : c’est le chemin par lequel on suit Jésus chaque jour.',
    v: [
      ['Luc 9:23', 'Il dit à tous: Si quelqu’un veut venir après moi, qu’il renonce à lui-même, qu’il se charge chaque jour de sa croix, et qu’il me suive.'],
      ['1 Timothée 4:7', '… exerce-toi à la piété.'],
      ['Galates 6:9', 'Ne nous lassons pas de faire le bien; car nous moissonnerons au temps convenable, si nous ne nous relâchons pas.'],
      ['Philippiens 3:14', 'Je cours vers le but pour obtenir le prix de la vocation céleste de Dieu en Jésus-Christ.'],
      ['Hébreux 12:1', '… courons avec persévérance dans la carrière qui nous est ouverte.'],
      ['Jean 8:31', 'Si vous demeurez dans ma parole, vous êtes vraiment mes disciples.']
    ]
  },
  priere: {
    title: 'Vie de prière', coach: 'Ne cherche pas la durée pour la durée : cherche sa présence. Commence, reste, persévère.',
    v: [
      ['Matthieu 6:6', 'Mais quand tu pries, entre dans ta chambre, ferme ta porte, et prie ton Père qui est là dans le lieu secret; et ton Père, qui voit dans le secret, te le rendra.'],
      ['Luc 18:1', 'Jésus leur adressa une parabole, pour montrer qu’il faut toujours prier, et ne point se relâcher.'],
      ['1 Thessaloniciens 5:17', 'Priez sans cesse.'],
      ['Jérémie 33:3', 'Invoque-moi, et je te répondrai; je t’annoncerai de grandes choses, des choses cachées, que tu ne connais pas.'],
      ['Marc 14:38', 'Veillez et priez, afin que vous ne tombiez pas dans la tentation; l’esprit est bien disposé, mais la chair est faible.'],
      ['Philippiens 4:6', 'Ne vous inquiétez de rien; mais en toute chose faites connaître vos besoins à Dieu par des prières et des supplications, avec des actions de grâces.']
    ]
  },
  meditation: {
    title: 'Méditation', coach: 'Ralentis. Relis un seul verset, demande : « Seigneur, que veux-tu me dire aujourd’hui ? »',
    v: [
      ['Josué 1:8', 'Que ce livre de la loi ne s’éloigne point de ta bouche; médite-le jour et nuit, pour agir fidèlement selon tout ce qui y est écrit; car c’est alors que tu auras du succès dans tes entreprises, c’est alors que tu réussiras.'],
      ['Psaume 1:2', 'Mais qui trouve son plaisir dans la loi de l’Éternel, et qui médite sa loi jour et nuit!'],
      ['Psaume 119:15', 'Je veux méditer tes ordonnances, avoir les yeux sur tes sentiers.'],
      ['Psaume 119:97', 'Combien j’aime ta loi! Elle est tout le jour l’objet de ma méditation.']
    ]
  },
  bible: {
    title: 'Lecture biblique', coach: 'Lis pour rencontrer Dieu, pas seulement pour finir un chapitre. Note ce qui te touche.',
    v: [
      ['Psaume 119:105', 'Ta parole est une lampe à mes pieds, et une lumière sur mon sentier.'],
      ['2 Timothée 3:16', 'Toute Écriture est inspirée de Dieu, et utile pour enseigner, pour convaincre, pour corriger, pour instruire dans la justice.'],
      ['Matthieu 4:4', 'Jésus répondit: Il est écrit: L’homme ne vivra pas de pain seulement, mais de toute parole qui sort de la bouche de Dieu.'],
      ['Actes 17:11', '… ils reçurent la parole avec beaucoup d’empressement, et ils examinaient chaque jour les Écritures, pour voir si ce qu’on leur disait était exact.']
    ]
  },
  jeune: {
    title: 'Jeûne et prière', coach: 'Le jeûne n’est pas pour impressionner : il affaiblit la chair pour tourner le cœur vers Dieu.',
    v: [
      ['Matthieu 6:17-18', 'Mais quand tu jeûnes, parfume ta tête et lave ton visage, afin de ne pas montrer aux hommes que tu jeûnes, mais à ton Père qui est dans le lieu secret; et ton Père, qui voit dans le secret, te le rendra.'],
      ['Ésaïe 58:6', 'Voici le jeûne auquel je prends plaisir: Détache les chaînes de la méchanceté, dénoue les liens de la servitude, renvoie libres ceux qu’on opprime, et romps toute espèce de joug.'],
      ['Joël 2:12', 'Maintenant encore, dit l’Éternel, revenez à moi de tout votre cœur, avec le jeûne, avec larmes et avec lamentations!']
    ]
  },
  evang: {
    title: 'Évangélisation', coach: 'Tu n’as pas à convaincre : tu es un témoin. Sors, parle, laisse l’Esprit faire le reste.',
    v: [
      ['Marc 16:15', 'Puis il leur dit: Allez par tout le monde, et prêchez la bonne nouvelle à toute la création.'],
      ['Matthieu 28:19', 'Allez, faites de toutes les nations des disciples.'],
      ['Actes 1:8', 'Mais vous recevrez une puissance, le Saint-Esprit survenant sur vous, et vous serez mes témoins.'],
      ['Romains 10:14', 'Comment donc invoqueront-ils celui en qui ils n’ont pas cru? Et comment croiront-ils en celui dont ils n’ont pas entendu parler? Et comment en entendront-ils parler, s’il n’y a personne qui prêche?']
    ]
  },
  ames: {
    title: 'Suivi des âmes', coach: 'Un appel, une visite, un mot d’encouragement : le suivi transforme une rencontre en disciple.',
    v: [
      ['Jean 21:16', '… Pais mes brebis.'],
      ['Galates 6:2', 'Portez les fardeaux les uns des autres, et vous accomplirez ainsi la loi de Christ.'],
      ['1 Thessaloniciens 5:14', 'Nous vous en prions aussi, frères, avertissez ceux qui vivent dans le désordre, consolez ceux qui sont abattus, soutenez les faibles, usez de patience envers tous.']
    ]
  },
  formation: {
    title: 'Formations et enseignements', coach: 'Apprendre pour mettre en pratique. Note une chose à appliquer après chaque enseignement.',
    v: [
      ['2 Timothée 2:15', 'Efforce-toi de te présenter devant Dieu comme un homme éprouvé, un ouvrier qui n’a point à rougir, qui dispense droitement la parole de la vérité.'],
      ['2 Timothée 2:2', 'Et ce que tu as entendu de moi en présence de beaucoup de témoins, confie-le à des hommes fidèles, qui soient capables de l’enseigner aussi à d’autres.'],
      ['Proverbes 4:7', 'Voici le commencement de la sagesse: Acquiers la sagesse, et avec tout ce que tu possèdes acquiers l’intelligence.']
    ]
  },
  livres: {
    title: 'Livres chrétiens', coach: 'Quelques pages chaque jour valent mieux qu’un grand élan sans lendemain.',
    v: [
      ['Proverbes 18:15', 'Un cœur intelligent acquiert la science, et l’oreille des sages cherche la science.'],
      ['2 Timothée 4:13', '… apporte … les livres, surtout les parchemins.'],
      ['Proverbes 4:7', 'Acquiers la sagesse, et avec tout ce que tu possèdes acquiers l’intelligence.']
    ]
  },
  retraite: {
    title: 'Retraites et consécration', coach: 'Mets-toi à l’écart pour écouter. Le silence devant Dieu n’est jamais du temps perdu.',
    v: [
      ['Marc 6:31', 'Et il leur dit: Venez vous-mêmes à l’écart dans un lieu désert, et reposez-vous un peu.'],
      ['Psaume 46:10', 'Arrêtez, et sachez que je suis Dieu.'],
      ['Luc 5:16', 'Et lui, il se retirait dans les déserts, et priait.']
    ]
  },
  journal: {
    title: 'Journal spirituel', coach: 'Écris ce que Dieu te montre : ce qui n’est pas noté s’oublie vite.',
    v: [
      ['Psaume 103:2', 'Mon âme, bénis l’Éternel, et n’oublie aucun de ses bienfaits!']
    ]
  }
};
