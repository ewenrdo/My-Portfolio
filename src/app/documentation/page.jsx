import DockNav from '../../assets/components/DockNav';
import CalendarLinkBuilder from '../../assets/components/CalendarLinkBuilder';
import courses from '../../assets/courses.json';

export const metadata = {
    title: 'Documentation API | Ewen Rodrigues de Oliveira',
    description: 'Documentation des endpoints publics du portfolio.',
};

const endpoints = [
    {
        method: 'GET',
        path: '/api/holidays-countdown',
        description: 'Récupère la date des prochaines vacances ainsi que plusieurs formats du compteur.',
        parameters: null,
        responseType: 'application/json',
        example: `{
  "timestamp": 1796903100000,
  "targetTimestamp": 1796903100000,
  "unixTimestamp": 1796903100,
  "isoTimestamp": "2026-12-10T12:45:00+01:00",
  "date": "2026-12-10",
  "time": "12:45:00",
  "days": 21,
  "hours": 4,
  "minutes": 30,
  "seconds": 15,
  "totalSeconds": 1855815,
  "countdown": {
    "days": 21,
    "hours": 4,
    "minutes": 30,
    "seconds": 15,
    "totalSeconds": 1855815
  }
}`,
        errorExample: `{
  "error": "Impossible de charger le compteur des vacances."
}`,
    },
    {
        method: 'GET',
        path: '/api/resources',
        description: 'Récupère l’arborescence complète des ressources universitaires au format JSON.',
        parameters: null,
        responseType: 'application/json',
        example: `[
  {
    "name": "Dossier",
    "slug": "slug-d-access-via-ewenrdo",
    "children": [
        {
            "name": "integration.pdf",
            "path": "https://ewenrdo.github.io/dl-mathinfo-vault/lessons/dl1_lmath_info/an2/integration/integration.pdf",
            "credits": "Ewen Rodrigues de Oliveira.",
            "title": "Chapitre 2 : Intégration de fonctions continues par morceaux",
            "date": "2026-04-09",
            "slug": "analyse-2-integration-de-fonctions-continues-par-morceaux"
        },
        {
            "name": "td1.pdf",
            "path": "/resources/university/an2/TD1_AN2.pdf",
            "credits": "Université Paris Cité. Amina Mecherbet.",
            "title": "TD1 AN2 : Dérivation",
            "date": "2026-06-16",
            "slug": "analyse-2-td1-derivation"
        },

        {
            "path": "https://www.ewenrdo.fr/visio-calendar",
            "name": "Calendrier des visios",
            "type": "link",
            "date": "2026-10-20",
            "slug": "visio-calendar"
        }
    ]
  }
]`,
        errorExample: `{
  "error": "Impossible de charger les ressources."
}`,
    },
    {
        method: 'GET',
        path: '/api/calendar.ics',
        description: 'Génère un lien de calendrier iCalendar pour l’emploi du temps. Depuis /timetable, choisissez vos matières puis ouvrez « Partager » : le lien « Abonnement calendrier (.ics) » du modal contient déjà les matières sélectionnées. Il peut aussi être construit directement avec le paramètre courses.',
        parameters: [
            { name: 'courses', required: false, type: 'string', description: 'Liste des codes de matières séparés par des virgules, par exemple `AC6,ST6,OP6`. Les matières du tronc commun sont toujours incluses. Sans ce paramètre, tous les cours sont retournés.' },
        ],
        calendarLinkBuilder: true,
        responseType: 'text/calendar',
        example: `BEGIN:VCALENDAR
PRODID:-//EwenRDO//Timetable//FR
VERSION:2.0
CALSCALE:GREGORIAN
BEGIN:VTIMEZONE
TZID:Europe/Paris
END:VTIMEZONE
BEGIN:VEVENT
UID:EVENEMENT-123
SUMMARY:Anneaux et corps
DTSTART;TZID=Europe/Paris:20261120T140000
DTEND;TZID=Europe/Paris:20261120T160000
LOCATION:Université Paris Cité
END:VEVENT
END:VCALENDAR`,
        errorExample: `{
  "error": "Impossible de générer le calendrier."
}`,
    },
    {
        method: 'POST',
        path: '/api/send-email',
        description: 'Envoie un retour sur une ressource ou propose une nouvelle ressource par e-mail.',
        bodyExamples: [
            {
                title: 'Exemple de feedback',
                example: `{
  "type": "feedback",
  "firstname": "Jean",
  "lastname": "Dupont",
  "resourceTitle": "Analyse 2",
  "resourceSlug": "analyse-2-integration",
  "comment": "Une erreur semble présente page 12."
}`,
            },
            {
                title: 'Exemple de suggestion',
                example: `{
  "type": "suggestion",
  "firstname": "Jean",
  "lastname": "Dupont",
  "contact": "jean.dupont@example.com",
  "resourceLink": "https://example.com/ressource.pdf",
  "consent": true
}`,
            },
        ],
        parameters: [
            { name: 'type', required: true, type: 'string', description: '`feedback` ou `suggestion`.' },
            { name: 'firstname', required: true, type: 'string', description: 'Prénom de l’expéditeur.' },
            { name: 'lastname', required: true, type: 'string', description: 'Nom de l’expéditeur.' },
            { name: 'resourceTitle', required: 'feedback', type: 'string', description: 'Titre de la ressource concernée.' },
            { name: 'resourceSlug', required: 'feedback', type: 'string', description: 'Slug de la ressource concernée.' },
            { name: 'comment', required: 'feedback', type: 'string', description: 'Commentaire ou correction à transmettre.' },
            { name: 'contact', required: 'suggestion', type: 'string', description: 'Moyen de contact proposé.' },
            { name: 'resourceLink', required: 'suggestion', type: 'string', description: 'Lien vers la ressource proposée.' },
            { name: 'consent', required: 'suggestion', type: 'boolean', description: 'Acceptation de la publication éventuelle.' },
        ],
        responseType: 'application/json',
        example: `{
  "success": true
}`,
        errorExample: `{
  "error": "Veuillez patienter 42 secondes."
}`,
    },
];

export default function DocumentationPage() {
    return (
        <div className="documentation-page">
            <main className="documentation-shell">
                <section className="documentation-copy">
                    <span className="documentation-kicker">Documentation technique</span>
                    <h1>Endpoints publics</h1>
                    <p>
                        Référence des accès disponibles pour utiliser les données et les fonctionnalités du portfolio.
                    </p>
                </section>

                <section className="documentation-explorer" aria-label="Documentation des endpoints">
                    {endpoints.map((endpoint) => (
                        <article className="api-card" key={`${endpoint.method}-${endpoint.path}`}>
                            <header className="api-card-header">
                                <span className={`api-method api-method-${endpoint.method.toLowerCase()}`}>
                                    {endpoint.method}
                                </span>
                                <code className="api-path">{endpoint.path}</code>
                            </header>

                            <p className="api-description">{endpoint.description}</p>

                            {endpoint.parameters && (
                                <div className="api-section">
                                    <h2>{endpoint.method === 'GET' ? 'Paramètres de requête' : 'Corps de la requête'}</h2>
                                    <div className="api-table-wrap">
                                        <table className="api-table">
                                            <thead>
                                                <tr>
                                                    <th>Paramètre</th>
                                                    <th>Type</th>
                                                    <th>Condition</th>
                                                    <th>Description</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {endpoint.parameters.map((parameter) => (
                                                    <tr key={parameter.name}>
                                                        <td><code>{parameter.name}</code></td>
                                                        <td>{parameter.type}</td>
                                                        <td>{parameter.required === true ? 'Obligatoire' : parameter.required === false ? 'Optionnel' : `Requis pour ${parameter.required}`}</td>
                                                        <td>{parameter.description}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {endpoint.bodyExamples?.map((bodyExample) => (
                                <div className="api-section" key={bodyExample.title}>
                                    <h3>{bodyExample.title}</h3>
                                    <pre><code>{bodyExample.example}</code></pre>
                                </div>
                            ))}

                            {endpoint.calendarLinkBuilder && (
                                <div className="api-section">
                                    <h2>Générer le lien iCalendar</h2>
                                    <p className="api-description">
                                        Sélectionnez les matières sur <code>/timetable</code>, cliquez sur « Partager », puis utilisez ou copiez le lien affiché sous « Abonnement calendrier (.ics) ». Vous pouvez aussi construire directement le lien ci-dessous.
                                    </p>
                                    <CalendarLinkBuilder courses={courses} />
                                </div>
                            )}

                            <div className="api-section">
                                <h2>Retour attendu</h2>
                                <span className="api-content-type">{endpoint.responseType}</span>
                                <pre><code>{endpoint.example}</code></pre>
                            </div>

                            <div className="api-section api-error-section">
                                <h2>Exemple d’erreur</h2>
                                <pre><code>{endpoint.errorExample}</code></pre>
                            </div>
                        </article>
                    ))}
                </section>
            </main>
            <DockNav />
        </div>
    );
}
