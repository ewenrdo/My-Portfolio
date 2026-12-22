import WikiClient from './wiki-client';

export const metadata = {
    title: 'Wiki — Ewen Rodrigues de Oliveira',
    description: 'Notes et réflexions personnelles.',
    robots: { index: false, follow: false },
};

export default function WikiPage() {
    return <WikiClient />;
}
