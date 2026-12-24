import katex from 'katex';
import styles from './theorem3-34.module.scss';

export const metadata = {
    title: 'Théorème 3.34',
    description: 'Un résultat classique sur les séries de fonctions et leur dérivation.',
    alternates: { canonical: 'https://ewenrdo.fr/theorem3-34' },
    robots: { index: false, follow: false },
};

function Math({ children, displayMode = false }) {
    return (
        <span
            dangerouslySetInnerHTML={{
                __html: katex.renderToString(children, { displayMode, throwOnError: true }),
            }}
        />
    );
}

export default function Theorem334Page() {
    return (
        <main className={styles.page}>
            <div className={styles.shell}>
                <header className={styles.intro}>
                    <span className={styles.kicker}>Archives de MI2</span>
                    <h1>Pour toutes ces heures passées avec Thierry Joly</h1>
                    <p>
                        À ce théorème qu'il a gravé dans nos mémoires. Toujours le même, et si satisfaisant.
                    </p>
                </header>

                <article className={styles.panel}>
                    <header className={styles.panelHeader}>
                        <span className={styles.mark} aria-hidden="true">
                            ∑
                        </span>
                        <div>
                            <h2 className={styles.title}>Théorème 3·34</h2>
                            <p className={styles.panelSubtitle}>La récitation n’est pas incluse.</p>
                        </div>
                    </header>

                    <p className={styles.statement}>
                        Soit <Math>{String.raw`\left(f_n\right)_{n\in\mathbb{N}}`}</Math> une suite de
                        fonctions d’un intervalle réel <Math>{String.raw`I`}</Math> dans{' '}
                        <Math>{String.raw`E`}</Math> telle que :
                    </p>
                    <ul className={styles.conditions}>
                        <li>
                            <Math>{String.raw`f_n`}</Math> est de classe{' '}
                            <Math>{String.raw`\mathcal{C}^1`}</Math> sur <Math>{String.raw`I`}</Math>,
                            pour tout <Math>{String.raw`n\in\mathbb{N}`}</Math> ;
                        </li>
                        <li>
                            <Math>{String.raw`\exists x_0\in I`}</Math> tel que la série{' '}
                            <Math>{String.raw`\sum_{n=0}^{+\infty} f_n(x_0)`}</Math> converge ;
                        </li>
                        <li>
                            la série de fonctions{' '}
                            <Math>{String.raw`\sum_{n=0}^{+\infty} f'_n`}</Math> converge
                            uniformément sur <Math>{String.raw`I`}</Math>.
                        </li>
                    </ul>

                    <p className={styles.then}>Alors</p>
                    <ol className={styles.conclusions}>
                        <li>
                            la série <Math>{String.raw`\sum_{n=0}^{+\infty} f_n`}</Math> converge
                            uniformément sur tout segment inclus dans <Math>{String.raw`I`}</Math> ;
                        </li>
                        <li>
                            la fonction somme{' '}
                            <Math>{String.raw`f=\sum_{n=0}^{+\infty} f_n`}</Math> est de classe{' '}
                            <Math>{String.raw`\mathcal{C}^1`}</Math> sur <Math>{String.raw`I`}</Math>,
                            et{' '}
                            <Math>{String.raw`f'=\sum_{n=0}^{+\infty} f'_n`}</Math>.
                        </li>
                    </ol>

                    <footer className={styles.footer}>
                        Source : le Saint Polycopié de Stéphane Vassout.
                    </footer>
                </article>
            </div>
        </main>
    );
}
