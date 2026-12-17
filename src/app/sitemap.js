export default function sitemap() {
    return [
        {
            url: 'https://ewenrdo.fr/',
            lastModified: new Date('2026-09-03'),
            changeFrequency: 'weekly',
            priority: 1,
        },
        {
            url: 'https://ewenrdo.fr/portfolio',
            lastModified: new Date('2026-09-03'),
            changeFrequency: 'monthly',
            priority: 0.9,
        },
        {
            url: 'https://ewenrdo.fr/ressources',
            lastModified: new Date('2026-09-03'),
            changeFrequency: 'daily',
            priority: 0.7,
        },
        {
            url: 'https://ewenrdo.fr/mcc',
            lastModified: new Date('2026-04-28'),
            changeFrequency: 'monthly',
            priority: 0.6,
        },
        {
            url: 'https://www.ewenrdo.fr/timetable',
            changeFrequency: 'weekly',
            priority: 0.9,
        },
    ];
}
