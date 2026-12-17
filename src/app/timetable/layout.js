export const metadata = {
    manifest: '/timetable-manifest.json',
    title: 'Emploi du temps DLMI — Université Paris Cité (Maths & Info)',
    description: 'Consultez l’emploi du temps interactif de la Double Licence Mathématiques et Informatique (DLMI) et des licences de mathématiques et d\'informatique à l’Université Paris Cité.',
    keywords: [
        'emploi du temps paris cité',
        'edt dlmi',
        'emploi du temps math info paris cité',
        'edt math univ paris diderot',
        'université paris cité',
    ],
    alternates: {
        canonical: 'https://www.ewenrdo.fr/timetable',
    },
    openGraph: {
        title: 'Emploi du temps DLMI - Université Paris Cité (Maths & Info)',
        description: 'Consultez l’emploi du temps en temps réel de la Double Licence Mathématiques et Informatique (DLMI) et des licences de mathématiques et d\'informatique à l’Université Paris Cité.',
        url: 'https://www.ewenrdo.fr/timetable',
        type: 'website',
    },
    appleWebApp: {
        capable: true,
        title: 'EDT DLMI',
        statusBarStyle: 'default',
    },
    icons: {
        apple: '/icons/timetable-192.png',
    },
};

export default function TimetableLayout({ children }) {
    return children;
}
