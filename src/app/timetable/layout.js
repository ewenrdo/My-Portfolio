export const metadata = {
    manifest: '/timetable-manifest.json',
    title: 'Emploi du temps · DLMI',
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
